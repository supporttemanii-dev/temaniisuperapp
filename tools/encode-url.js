// Sandikan URL Web App Apps Script untuk CONFIG.SERVER_KEY
// Pemakaian: node tools/encode-url.js "https://script.google.com/macros/s/XXXX/exec"
const url = process.argv[2];
if (!url || !/^https:\/\/script\.google\.com\//.test(url)) { console.error('Berikan URL Web App Apps Script (https://script.google.com/...)'); process.exit(1); }
const SALT = 'temanii';
let x = '';
for (let i = 0; i < url.length; i++) x += String.fromCharCode(url.charCodeAt(i) ^ SALT.charCodeAt(i % SALT.length));
console.log(Buffer.from(x, 'binary').toString('base64').split('').reverse().join(''));
