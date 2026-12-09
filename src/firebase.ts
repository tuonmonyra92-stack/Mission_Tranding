/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { MissionOrder, MissionMember, BudgetItem } from './types';

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

// Provider setup
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
// Request Google Sheets and Drive permissions
googleProvider.addScope('https://www.googleapis.com/auth/spreadsheets');
googleProvider.addScope('https://www.googleapis.com/auth/drive.file');

// In-memory token cache for optional Google Sheets REST export
let cachedAccessToken: string | null = null;
let isSigningIn = false;

// Subscribe to Firebase Auth state for Firestore Cloud Sync
export const subscribeToAuth = (
  callback: (state: { authReady: boolean; user: User | null }) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (!user && !isSigningIn) {
      cachedAccessToken = null;
    }
    callback({ authReady: true, user });
  });
};

// Initialize auth state listener (legacy helper)
export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

// Login handler
export const googleSignIn = async (): Promise<{ user: User; accessToken: string }> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken || '';
    cachedAccessToken = accessToken || null;
    return { user: result.user, accessToken };
  } catch (error: any) {
    console.error('Error during Google sign in:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

// Logout handler
export const googleSignOut = async () => {
  await auth.signOut();
  cachedAccessToken = null;
};

// Retrieve token in-memory
export const getCachedToken = (): string | null => {
  return cachedAccessToken;
};

// Set token manually (e.g. from state restore)
export const setCachedToken = (token: string | null) => {
  cachedAccessToken = token;
};

// Format members helper
const formatMembersToString = (members: MissionMember[]): string => {
  return members
    .map((m) => `${m.name} (${m.gender} - ${m.role} - ${m.position})`)
    .join('; ');
};

// Format budget items helper
const formatBudgetToString = (budgetItems: BudgetItem[]): string => {
  return budgetItems
    .map((b) => `${b.category}: ${b.description} (${b.quantity} x ${b.unitPrice} ${b.currency})`)
    .join('; ');
};

// Map mission status to Khmer label
const getStatusLabelKh = (status: string): string => {
  switch (status) {
    case 'draft': return 'សេចក្តីព្រាង (Draft)';
    case 'pending': return 'រង់ចាំការពិនិត្យ (Pending)';
    case 'approved': return 'បានអនុម័ត (Approved)';
    case 'ongoing': return 'កំពុងចុះបេសកកម្ម (Ongoing)';
    case 'completed': return 'បានបញ្ចប់ (Completed)';
    default: return status;
  }
};

/**
 * Creates a brand new Google Sheet in the user's Google Drive.
 */
export const createSpreadsheetInDrive = async (token: string, title: string): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> => {
  const response = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: title,
      },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`បរាជ័យក្នុងការបង្កើត Google Sheet: ${errorText}`);
  }

  const data = await response.json();
  return {
    spreadsheetId: data.spreadsheetId,
    spreadsheetUrl: data.spreadsheetUrl,
  };
};

/**
 * Populates data into the given spreadsheet ID.
 */
export const populateSpreadsheetData = async (token: string, spreadsheetId: string, missions: MissionOrder[]): Promise<void> => {
  // Construct spreadsheet grid rows
  const headerRow = [
    'ល.រ',
    'លេខលិខិតបញ្ជា',
    'ឈ្មោះបេសកកម្ម/កម្មវិធី',
    'ក្រសួង/ស្ថាប័ន/ក្រុមហ៊ុន',
    'អគ្គនាយកដ្ឋាន/នាយកដ្ឋាន',
    'ខេត្តគោលដៅ',
    'ថ្ងៃចាប់ផ្តើម',
    'ថ្ងៃបញ្ចប់',
    'រយៈពេល (ថ្ងៃ)',
    'មធ្យោបាយធ្វើដំណើរ',
    'សមាជិកក្រុមការងារ',
    'ថវិកាសរុប (រៀល)',
    'ថវិកាសរុប ($)',
    'ស្ថានភាព',
    'អ្នកចុះហត្ថលេខា',
    'កាលបរិច្ឆេទបង្កើត'
  ];

  const valueRows = missions.map((m, index) => [
    index + 1,
    m.code || '',
    m.title || '',
    m.organization || '',
    m.subOrganization || '',
    m.destinations.join(', ') || '',
    m.startDate || '',
    m.endDate || '',
    m.durationDays || 0,
    m.transportation || '',
    formatMembersToString(m.members),
    m.totalBudgetRiels || 0,
    m.totalBudgetDollars || 0,
    getStatusLabelKh(m.status),
    `${m.signatoryTitle || ''} - ${m.signatoryName || ''}`,
    m.createdAt ? new Date(m.createdAt).toLocaleDateString('km-KH') : ''
  ]);

  const bodyData = [
    ['របាយការណ៍បញ្ជីលិខិតបញ្ជាបេសកកម្មផ្លូវការ (ទម្រង់រដ្ឋបាលជាតិ)'],
    [`កាលបរិច្ឆេទបង្កើតរបាយការណ៍៖ ${new Date().toLocaleDateString('km-KH')} (ម៉ោង៖ ${new Date().toLocaleTimeString('km-KH')})`],
    [], // empty spacer row
    headerRow,
    ...valueRows
  ];

  const updateResponse = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Sheet1!A1?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        range: 'Sheet1!A1',
        majorDimension: 'ROWS',
        values: bodyData,
      }),
    }
  );

  if (!updateResponse.ok) {
    const errorText = await updateResponse.text();
    throw new Error(`បរាជ័យក្នុងការសរសេរទិន្នន័យទៅកាន់ Google Sheet: ${errorText}`);
  }
};

/**
 * Formats spreadsheet cells beautifully with Khmer Font, custom grid alignment, colored headers, and auto-sized widths.
 */
export const applySpreadsheetStyles = async (token: string, spreadsheetId: string, rowCount: number): Promise<void> => {
  const requests = [
    // 1. Format Title Banner Row (Row 1)
    {
      repeatCell: {
        range: {
          sheetId: 0,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: 16
        },
        cell: {
          userEnteredFormat: {
            textFormat: {
              bold: true,
              fontSize: 16,
              foregroundColor: { red: 0.95, green: 0.6, blue: 0.15 }, // Amber color
              fontFamily: 'Khmer OS Battambang'
            },
            horizontalAlignment: 'LEFT'
          }
        },
        fields: 'userEnteredFormat(textFormat,horizontalAlignment)'
      }
    },
    // 2. Format Metadata row (Row 2)
    {
      repeatCell: {
        range: {
          sheetId: 0,
          startRowIndex: 1,
          endRowIndex: 2,
          startColumnIndex: 0,
          endColumnIndex: 16
        },
        cell: {
          userEnteredFormat: {
            textFormat: {
              italic: true,
              fontSize: 10,
              foregroundColor: { red: 0.5, green: 0.5, blue: 0.5 },
              fontFamily: 'Khmer OS Battambang'
            }
          }
        },
        fields: 'userEnteredFormat(textFormat)'
      }
    },
    // 3. Format Main Table Header (Row 4)
    {
      repeatCell: {
        range: {
          sheetId: 0,
          startRowIndex: 3,
          endRowIndex: 4,
          startColumnIndex: 0,
          endColumnIndex: 16
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.086, green: 0.098, blue: 0.133 }, // #161922 Charcoal/Slate dark mode match
            textFormat: {
              bold: true,
              fontSize: 10,
              foregroundColor: { red: 1.0, green: 1.0, blue: 1.0 },
              fontFamily: 'Khmer OS Battambang'
            },
            borders: {
              top: { style: 'SOLID', width: 1, color: { red: 0.2, green: 0.2, blue: 0.2 } },
              bottom: { style: 'SOLID_MEDIUM', width: 2, color: { red: 0.95, green: 0.6, blue: 0.15 } },
              left: { style: 'SOLID', width: 1, color: { red: 0.2, green: 0.2, blue: 0.2 } },
              right: { style: 'SOLID', width: 1, color: { red: 0.2, green: 0.2, blue: 0.2 } }
            },
            horizontalAlignment: 'CENTER',
            verticalAlignment: 'MIDDLE'
          }
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,borders,horizontalAlignment,verticalAlignment)'
      }
    },
    // 4. Format Table Cells and Borders (Row 5 to End)
    {
      repeatCell: {
        range: {
          sheetId: 0,
          startRowIndex: 4,
          endRowIndex: rowCount,
          startColumnIndex: 0,
          endColumnIndex: 16
        },
        cell: {
          userEnteredFormat: {
            textFormat: {
              fontSize: 10,
              fontFamily: 'Khmer OS Battambang'
            },
            borders: {
              top: { style: 'SOLID', width: 1, color: { red: 0.85, green: 0.85, blue: 0.85 } },
              bottom: { style: 'SOLID', width: 1, color: { red: 0.85, green: 0.85, blue: 0.85 } },
              left: { style: 'SOLID', width: 1, color: { red: 0.85, green: 0.85, blue: 0.85 } },
              right: { style: 'SOLID', width: 1, color: { red: 0.85, green: 0.85, blue: 0.85 } }
            },
            verticalAlignment: 'MIDDLE'
          }
        },
        fields: 'userEnteredFormat(textFormat,borders,verticalAlignment)'
      }
    },
    // 5. Align columns correctly (e.g. Center short fields, Right align budgets)
    {
      repeatCell: {
        range: {
          sheetId: 0,
          startRowIndex: 4,
          endRowIndex: rowCount,
          startColumnIndex: 11, // Riels Total Budget
          endColumnIndex: 13 // USD Total Budget
        },
        cell: {
          userEnteredFormat: {
            horizontalAlignment: 'RIGHT'
          }
        },
        fields: 'userEnteredFormat(horizontalAlignment)'
      }
    },
    {
      repeatCell: {
        range: {
          sheetId: 0,
          startRowIndex: 4,
          endRowIndex: rowCount,
          startColumnIndex: 5, // destinations, dates, durations, status
          endColumnIndex: 10
        },
        cell: {
          userEnteredFormat: {
            horizontalAlignment: 'CENTER'
          }
        },
        fields: 'userEnteredFormat(horizontalAlignment)'
      }
    },
    {
      repeatCell: {
        range: {
          sheetId: 0,
          startRowIndex: 4,
          endRowIndex: rowCount,
          startColumnIndex: 13, // Status
          endColumnIndex: 14
        },
        cell: {
          userEnteredFormat: {
            horizontalAlignment: 'CENTER'
          }
        },
        fields: 'userEnteredFormat(horizontalAlignment)'
      }
    },
    // 6. Auto-resize all columns to fit the content beautifully
    {
      autoResizeDimensions: {
        dimensions: {
          sheetId: 0,
          dimension: 'COLUMNS',
          startIndex: 0,
          endIndex: 16
        }
      }
    }
  ];

  const batchResponse = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ requests }),
  });

  if (!batchResponse.ok) {
    const errorText = await batchResponse.text();
    console.warn(`បរាជ័យក្នុងការកំណត់ទម្រង់ format Google Sheet (ប៉ុន្តែទិន្នន័យត្រូវបានរក្សាទុក): ${errorText}`);
  }
};

/**
 * Imports missions back from a Google Sheet.
 * Reads Sheet1 starting from A5 (index 4) and rebuilds the missions list structure.
 */
export const importMissionsFromGoogleSheets = async (token: string, spreadsheetId: string): Promise<Partial<MissionOrder>[]> => {
  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Sheet1!A5:P1000`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  if (!response.ok) {
    throw new Error('មិនអាចអានទិន្នន័យពី Google Sheet នេះបានទេ។ សូមពិនិត្យមើលទ្រង់ទ្រាយសន្លឹកកិច្ចការឡើងវិញ។');
  }

  const data = await response.json();
  const rows: string[][] = data.values || [];

  return rows.map((row) => {
    const code = row[1] || '';
    const title = row[2] || '';
    const organization = row[3] || '';
    const subOrganization = row[4] || '';
    const destinations = row[5] ? row[5].split(',').map((d) => d.trim()) : [];
    const startDate = row[6] || '';
    const endDate = row[7] || '';
    const durationDays = Number(row[8]) || 1;
    const transportation = row[9] || '';
    
    // Parse team members string
    // Format: "សឿង រដ្ឋា (ប្រុស - ប្រធានក្រុម - ប្រធានការិយាល័យ); គីម ស្រីអូន (ស្រី - ...)"
    const membersStr = row[10] || '';
    const members: MissionMember[] = [];
    if (membersStr) {
      const parts = membersStr.split(';');
      parts.forEach((p, idx) => {
        const item = p.trim();
        if (!item) return;
        const nameMatch = item.match(/^([^(]+)/);
        const bracketMatch = item.match(/\(([^)]+)\)/);
        
        const name = nameMatch ? nameMatch[1].trim() : `សមាជិក ${idx + 1}`;
        let gender: 'ប្រុស' | 'ស្រី' = 'ប្រុស';
        let role = 'សមាជិក';
        let position = 'មន្ត្រី';
        
        if (bracketMatch) {
          const innerParts = bracketMatch[1].split('-').map((x) => x.trim());
          if (innerParts[0] === 'ស្រី' || innerParts[0] === 'ប្រុស') {
            gender = innerParts[0] as 'ប្រុស' | 'ស្រី';
          }
          if (innerParts[1]) role = innerParts[1];
          if (innerParts[2]) position = innerParts[2];
        }

        members.push({
          id: `imported-member-${idx}-${Math.random().toString(36).substring(2, 6)}`,
          name,
          gender,
          role,
          position,
          department: subOrganization
        });
      });
    }

    const totalBudgetRiels = Number(row[11]) || 0;
    const totalBudgetDollars = Number(row[12]) || 0;

    // Parse status
    let status: MissionOrder['status'] = 'draft';
    const statusText = row[13] || '';
    if (statusText.includes('កំពុងចុះ')) status = 'ongoing';
    else if (statusText.includes('រង់ចាំ')) status = 'pending';
    else if (statusText.includes('អនុម័ត')) status = 'approved';
    else if (statusText.includes('បញ្ចប់')) status = 'completed';

    // Parse signatory title - signatory name
    const signatoryStr = row[14] || '';
    let signatoryTitle = 'ប្រធានអង្គភាព';
    let signatoryName = '';
    if (signatoryStr) {
      const sigParts = signatoryStr.split('-').map((s) => s.trim());
      if (sigParts.length > 1) {
        signatoryTitle = sigParts[0];
        signatoryName = sigParts[1];
      } else {
        signatoryName = signatoryStr;
      }
    }

    return {
      id: `imported-${Math.random().toString(36).substring(2, 9)}`,
      code,
      title,
      organization,
      subOrganization,
      destinations,
      startDate,
      endDate,
      durationDays,
      transportation,
      objective: 'ចុះបេសកកម្មផ្លូវការ (នាំចូលពី Google Sheet)',
      expectedOutcome: 'លទ្ធផលរំពឹងទុក (នាំចូលពី Google Sheet)',
      members,
      budgetItems: [], // Set a default budget item or mock empty list since detail budget rows are consolidated
      totalBudgetRiels,
      totalBudgetDollars,
      status,
      signedPlace: 'រាជធានីភ្នំពេញ',
      signedDate: startDate || new Date().toISOString().split('T')[0],
      signatoryTitle,
      signatoryName,
      createdAt: new Date().toISOString()
    };
  });
};
