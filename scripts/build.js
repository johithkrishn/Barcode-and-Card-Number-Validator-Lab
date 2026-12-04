// Builds a single self-contained index.html (CSS + JS inlined) so the page
// works however it is opened: double-click, file preview, or a web server.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

let html = read('src/template.html');
const inlineJs = (src) => `<script>\n${read(src).replace(/<\/script/gi, '<\\/script')}\n</script>`;
html = html.replace('<link rel="stylesheet" href="css/style.css" />', () => `<style>\n${read('css/style.css')}\n</style>`);
html = html.replace('<script src="js/checkdigit.js"></script>', () => inlineJs('js/checkdigit.js'));
html = html.replace('<script src="js/app.js"></script>', () => inlineJs('js/app.js'));
if (/src="js\/|href="css\//.test(html)) throw new Error('build: an external file reference was not inlined');
fs.writeFileSync(path.join(root, 'index.html'), html);
console.log('Built index.html (' + Math.round(html.length / 1024) + ' KB, fully self-contained)');
