const fs = require('node:fs');
const path = require('node:path');

function createRegistry() {
  const commandList = [];
  for (const file of fs.readdirSync(__dirname)) {
    if (!file.endsWith('.js') || file === 'index.js') continue;
    const command = require(path.join(__dirname, file));
    if (command && command.data && typeof command.execute === 'function') commandList.push(command);
  }
  const byName = new Map(commandList.map((c) => [c.data.name, c]));
  const prefixList = commandList.filter((c) => c.prefix);
  function findPrefix(name) {
    const lower = name.toLowerCase();
    return prefixList.find((c) => c.prefix.name === lower || (c.prefix.aliases || []).includes(lower)) || null;
  }
  return { list: () => commandList, get: (name) => byName.get(name) || null, findPrefix };
}

module.exports = { createRegistry };
