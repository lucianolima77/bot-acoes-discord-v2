
const sqlite3 = require("sqlite3").verbose();
const db = new sqlite3.Database("./acoes.db");

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS acoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      responsavel TEXT NOT NULL,
      responsavel_id TEXT,
      data_acao TEXT NOT NULL,
      escalados TEXT NOT NULL,
      resultado TEXT NOT NULL,
      dinheiro INTEGER NOT NULL,
      criado_em TEXT NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS config (
      chave TEXT PRIMARY KEY,
      valor TEXT
    )
  `);
});

function getConfig(chave) {
  return new Promise((resolve, reject) => {
    db.get("SELECT valor FROM config WHERE chave = ?", [chave], (err, row) => {
      if (err) reject(err);
      else resolve(row ? row.valor : null);
    });
  });
}

function setConfig(chave, valor) {
  return new Promise((resolve, reject) => {
    db.run(
      "INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor",
      [chave, valor],
      err => err ? reject(err) : resolve()
    );
  });
}

module.exports = { db, getConfig, setConfig };
