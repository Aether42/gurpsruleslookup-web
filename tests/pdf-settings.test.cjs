const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

// Exercise the inline app code with synthetic folder entries and no browser permissions.
function library(books) {
  const html = readFileSync(require.resolve('../index.html'), 'utf8');
  const script = html.split('<script>').pop().split('</script>')[0];
  new vm.Script(script);
  const code = script.slice(script.indexOf('const PDFJS ='), script.indexOf('/* ---------- wiring'));
  const context = {
    window: {}, location: new URL('https://example.org/'), URL,
    localStorage: { setItem() {} }, referenceBooks: new Map(),
    addLookup() {}, listingFor() {}, listingForId() {}, render() {}, renderOwned() {},
    $: () => ({ hidden: true, classList: { add() {}, remove() {} } }),
    setTimeout() {}, clearTimeout() {}
  };
  const app = vm.runInNewContext(code + '\n({ PDF, useFiles, fileFor, settingsBackup, importSettings, offsetFor })', context);
  app.PDF.books = books;
  app.scan = (folder, paths) => app.useFiles(paths.map(p => ({ name: p.split('/').pop(), path: folder + '/' + p })), folder);
  app.restore = data => app.importSettings({ text: async () => JSON.stringify(data) });
  return app;
}

test('restore manual and automatic matches after browser data loss and a folder rename', async () => {
  const books = Array.from({ length: 217 }, (_, i) => 'Volume ' + i);
  const files = books.map((b, i) => (i < 175 ? b : 'custom-' + i) + '.pdf');
  const old = library(books);
  old.scan('Old', files);
  assert.equal(books.filter(old.fileFor).length, 175);
  for (let i = 175; i < books.length; i++) old.PDF.settings.assign[books[i]] = 'Old/' + files[i];
  old.PDF.settings.offsets[books[200]] = 7;
  const backup = old.settingsBackup();
  assert.equal(Object.keys(backup.automatic).length, 175);
  const fresh = library(books);
  await fresh.restore(backup);
  fresh.scan('New', files);
  assert.equal(books.filter(fresh.fileFor).length, 217);
  assert.equal(fresh.offsetFor(books[200]), 7);
  fresh.PDF.auto = {};
  assert.equal(fresh.fileFor(books[0]).path, 'New/Volume 0.pdf');
});

test('legacy choices survive ambiguous filenames, removals, and switching back', async () => {
  const app = library(['One', 'Two', 'Three', 'Basic']);
  await app.restore({ kind: 'pdf-settings', version: 2, offsets: {},
    assign: { One: 'Old/a.pdf', Two: '', Three: 'Picked files/b.pdf', Basic: 'Old/Basic Set Revised.pdf' } });
  app.scan('New', ['x/a.pdf', 'y/a.pdf', 'Two.pdf', 'b.pdf', 'Basic Set Revised.pdf']);
  assert.equal(app.fileFor('One'), null);
  assert.equal(app.fileFor('Two'), null);
  assert.equal(app.fileFor('Three').path, 'New/b.pdf');
  assert.equal(app.fileFor('Basic'), null);
  app.scan('Old', ['a.pdf', 'x/a.pdf']);
  assert.equal(app.fileFor('One').path, 'Old/a.pdf');
});
