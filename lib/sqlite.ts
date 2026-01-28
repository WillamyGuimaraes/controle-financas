
// Usamos o initSqlJs global do script tag no index.html
declare var initSqlJs: any;

let db: any = null;
const DB_NAME = 'finance_pro_sqlite.db';
let fileHandle: FileSystemFileHandle | null = null;

export const initDB = async (): Promise<any> => {
  if (db) return db;

  const SQL = await initSqlJs({
    locateFile: (file: string) => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.12.0/${file}`,
  });

  fileHandle = await getStoredFileHandle();
  let savedData: ArrayBuffer | null = null;
  
  if (fileHandle) {
    try {
      const options = { mode: 'readwrite' as any };
      if (await (fileHandle as any).queryPermission(options) === 'granted') {
        const file = await fileHandle.getFile();
        savedData = await file.arrayBuffer();
        console.log("🛠️ SQLite: Arquivo local vinculado carregado com sucesso.");
      }
    } catch (e) {
      console.warn("⚠️ SQLite: Não foi possível acessar o arquivo vinculado automaticamente.", e);
    }
  }

  if (!savedData) {
    savedData = await loadFromIndexedDB();
  }
  
  if (savedData) {
    db = new SQL.Database(new Uint8Array(savedData));
  } else {
    db = new SQL.Database();
    console.log("🛠️ SQLite: Criando novo banco de dados local.");
    createSchema(db);
  }

  return db;
};

const createSchema = (database: any) => {
  database.run(`
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS users (email TEXT PRIMARY KEY, password TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT, balance REAL, color TEXT);
    CREATE TABLE IF NOT EXISTS cards (id TEXT PRIMARY KEY, name TEXT NOT NULL, limit_val REAL, current_spend REAL, closing_day INTEGER, due_day INTEGER, color TEXT);
    CREATE TABLE IF NOT EXISTS transactions (id TEXT PRIMARY KEY, description TEXT NOT NULL, amount REAL NOT NULL, type TEXT, date TEXT, category_id TEXT, account_id TEXT, card_id TEXT);
    
    INSERT OR IGNORE INTO settings (key, value) VALUES ('theme', 'light'), ('accent_color', '#6366f1');
    INSERT OR IGNORE INTO users (email, password) VALUES ('admin@financepro.com', 'admin123');
  `);
};

export const resetDatabase = async () => {
  if (!db) return;
  db.run("DELETE FROM transactions");
  db.run("DELETE FROM accounts");
  db.run("DELETE FROM cards");
  console.log("🛠️ SQLite: Banco de dados resetado.");
  await saveDB();
  window.location.reload();
};

export const seedTestData = async () => {
  if (!db) return;
  const categories = ['1', '2', '3', '4', '5'];
  const accountId = 'acc-seed';
  
  db.run("INSERT OR IGNORE INTO accounts VALUES (?,?,?,?,?)", [accountId, 'Conta Teste Local', 'CHECKING', 5000, '#10b981']);
  
  for (let i = 0; i < 30; i++) {
    const id = `seed-${i}-${Date.now()}`;
    const amount = Math.floor(Math.random() * 200) + 10;
    const date = new Date();
    date.setDate(date.getDate() - Math.floor(Math.random() * 30));
    const dateStr = date.toISOString().split('T')[0];
    const cat = categories[Math.floor(Math.random() * categories.length)];
    
    db.run("INSERT INTO transactions VALUES (?,?,?,?,?,?,?,?)", 
      [id, `Gasto de Teste #${i}`, amount, 'EXPENSE', dateStr, cat, accountId, null]);
  }
  
  console.log("🛠️ SQLite: 30 transações de teste inseridas.");
  await saveDB();
  window.location.reload();
};

export const saveDB = async () => {
  if (!db) return;
  const data = db.export();
  await persistToIndexedDB(data);
  if (fileHandle) {
    try {
      const writable = await (fileHandle as any).createWritable();
      await writable.write(data);
      await writable.close();
      console.log("🛠️ SQLite: Sincronizado com arquivo físico.");
    } catch (e) {
      console.error("❌ Erro ao sincronizar arquivo local:", e);
    }
  }
};

export const authenticateUser = (email: string, pass: string): boolean => {
  if (!db) return false;
  const res = db.exec("SELECT password FROM users WHERE email = ?", [email]);
  if (res.length > 0 && res[0].values.length > 0) {
    return res[0].values[0][0] === pass;
  }
  return false;
};

export const updateSetting = (key: string, value: string) => {
  if (!db) return;
  db.run("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", [key, value]);
  saveDB();
};

export const getSetting = (key: string, defaultValue: string): string => {
  if (!db) return defaultValue;
  const res = db.exec("SELECT value FROM settings WHERE key = ?", [key]);
  return res[0]?.values[0]?.[0] || defaultValue;
};

export const linkRealLocalFile = async (): Promise<boolean> => {
  try {
    const [handle] = await (window as any).showOpenFilePicker({
      types: [{
        description: 'Banco de Dados SQLite',
        accept: { 'application/x-sqlite3': ['.db'] },
      }],
      multiple: false
    });
    fileHandle = handle;
    await storeFileHandle(handle);
    if (db) await saveDB();
    return true;
  } catch (e) {
    return false;
  }
};

export const isFileLinked = () => !!fileHandle;

export const exportDBForDBeaver = () => {
  if (!db) return;
  const data = db.export();
  const blob = new Blob([data], { type: 'application/x-sqlite3' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'finance_pro_mobile.db';
  a.click();
  URL.revokeObjectURL(url);
};

async function storeFileHandle(handle: FileSystemFileHandle) {
  const request = indexedDB.open('FinanceProConfig', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('config');
  request.onsuccess = () => {
    const database = request.result;
    const tx = database.transaction('config', 'readwrite');
    tx.objectStore('config').put(handle, 'db_file_handle');
  };
}

async function getStoredFileHandle(): Promise<FileSystemFileHandle | null> {
  return new Promise((resolve) => {
    const request = indexedDB.open('FinanceProConfig', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('config');
    request.onsuccess = () => {
      const database = request.result;
      const tx = database.transaction('config', 'readonly');
      const getReq = tx.objectStore('config').get('db_file_handle');
      getReq.onsuccess = () => resolve(getReq.result || null);
    };
    request.onerror = () => resolve(null);
  });
}

async function persistToIndexedDB(data: Uint8Array) {
  return new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('FinanceProOffline', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => {
      const database = request.result;
      const tx = database.transaction('files', 'readwrite');
      tx.objectStore('files').put(data, DB_NAME);
      tx.oncomplete = () => resolve();
    };
    request.onerror = () => reject(request.error);
  });
}

async function loadFromIndexedDB(): Promise<ArrayBuffer | null> {
  return new Promise((resolve) => {
    const request = indexedDB.open('FinanceProOffline', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => {
      const database = request.result;
      const tx = database.transaction('files', 'readonly');
      const getReq = tx.objectStore('files').get(DB_NAME);
      getReq.onsuccess = () => resolve(getReq.result || null);
    };
    request.onerror = () => resolve(null);
  });
}

export const getDB = () => db;
