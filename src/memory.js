// Memoria spectatorilor: cine sunt, câte au donat, ce au povestit.
// Asta e „șanțul” personajului: un om care e ținut minte se întoarce.
import fs from 'node:fs';
import path from 'node:path';
import { rankFor } from './economy.js';

const MAX_NOTES = 8;

export class Memory {
  constructor(dir) {
    this.file = path.join(dir, 'viewers.json');
    this.stateFile = path.join(dir, 'castle.json');
    fs.mkdirSync(dir, { recursive: true });
    this.viewers = readJson(this.file, {});
    this.castle = readJson(this.stateFile, { totalCoins: 0, lives: 0, energy: 60 });
    this._saveTimer = null;
  }

  get(userId) {
    return this.viewers[userId] || null;
  }

  touch(user) {
    if (!user?.userId) return null;
    const now = Date.now();
    let v = this.viewers[user.userId];
    if (!v) {
      v = this.viewers[user.userId] = {
        userId: user.userId,
        uniqueId: user.uniqueId,
        nickname: user.nickname,
        firstSeen: now,
        lastSeen: 0,
        visits: 0,
        coins: 0,
        gifts: 0,
        notes: [],
      };
    }
    if (now - v.lastSeen > 3 * 60 * 60 * 1000) v.visits += 1; // vizită nouă după 3h
    v.lastSeen = now;
    if (user.uniqueId) v.uniqueId = user.uniqueId;
    if (user.nickname) v.nickname = user.nickname;
    this.save();
    return v;
  }

  addCoins(user, coins) {
    const v = this.touch(user);
    if (!v) return null;
    const before = rankFor(v.coins);
    v.coins += coins;
    v.gifts += 1;
    this.castle.totalCoins += coins;
    this.save();
    const after = rankFor(v.coins);
    return { viewer: v, rankUp: before !== after ? after : null };
  }

  remember(userId, fact) {
    const v = this.viewers[userId];
    if (!v || !fact) return;
    const clean = String(fact).trim().slice(0, 140);
    if (!clean || v.notes.includes(clean)) return;
    v.notes.push(clean);
    if (v.notes.length > MAX_NOTES) v.notes.shift();
    this.save();
  }

  findByName(name) {
    if (!name) return null;
    const n = name.toLowerCase().replace(/^@/, '');
    return (
      Object.values(this.viewers).find(
        (v) => v.uniqueId?.toLowerCase() === n || v.nickname?.toLowerCase() === n,
      ) || null
    );
  }

  topDonors(limit = 5) {
    return Object.values(this.viewers)
      .filter((v) => v.coins > 0)
      .sort((a, b) => b.coins - a.coins)
      .slice(0, limit);
  }

  save() {
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => this.flush(), 1500);
  }

  flush() {
    clearTimeout(this._saveTimer);
    writeJson(this.file, this.viewers);
    writeJson(this.stateFile, this.castle);
  }
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(file, data) {
  const json = JSON.stringify(data, null, 2);
  const tmp = file + '.tmp';
  try {
    fs.writeFileSync(tmp, json);
    fs.renameSync(tmp, file);
  } catch {
    // Pe Windows, antivirusul poate bloca redenumirea: scriem direct.
    fs.writeFileSync(file, json);
    try { fs.rmSync(tmp, { force: true }); } catch { /* ignorăm */ }
  }
}
