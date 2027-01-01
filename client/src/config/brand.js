// Change the product name here. index.html holds the title shown before the app loads.
export const brand = { name: 'MG Wallet', line: 'Know what is free to spend before payday.', backups: true } // backups: the records live on the phone, so the app reminds about saving a copy
// The mark on a 1024 square: a ring chart that forms a G, with an M inside. All lines are 88 or 80 wide.
// After a change, run node mobile/scripts/splash.js to redraw the app icon, favicon and splash.
// mobile/index.html and AppLock.swift draw the same ring so that it can move.
export const mark = {
  m: 'M338 634V404L487 560 636 404V634',
  ring: [['#c5f4d8', 'M640 512H850A338 338 0 0 1 451.8 844.6'], ['#f2c14e', 'M412.4 835A338 338 0 0 1 181.3 442.1'], ['#ff9c88', 'M192.1 403A338 338 0 0 1 731.8 255.2']]
}
