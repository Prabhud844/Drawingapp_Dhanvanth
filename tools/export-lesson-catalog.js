var fs = require('fs'), path = require('path'), vm = require('vm');
var web = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'www');
['shapes.js', 'lessons.js'].forEach(function (f) { vm.runInThisContext(fs.readFileSync(path.join(web, f), 'utf8'), { filename: f }); });
var out = ['# DoodleCoach — Built-in lesson catalogue', '', '40 original lessons · 200 drawing steps · 120 photo-check questions', '', 'Shape codes are defined in `app/src/main/assets/www/lessons.js` and rendered by `shapes.js`.', ''];
LESSONS.forEach(function (l) {
  out.push('## ' + l.em + ' ' + l.n, '', '- **ID:** `' + l.id + '`', '- **Category:** ' + l.c, '- **Level:** ' + l.l, '', '**Steps**', '');
  l.s.forEach(function (s, i) {
    out.push((i + 1) + '. ' + s[0]);
    out.push('   - Shape codes: `' + s[1].join('` · `') + '`');
  });
  out.push('', '**Photo-check questions**', '');
  (l.q || []).forEach(function (q) { out.push('- ' + q[0] + ' (returns to step ' + (q[1] + 1) + ')'); });
  out.push('', '**Celebration:** ' + l.cheer, '', '---', '');
});
fs.writeFileSync(path.join(__dirname, '..', 'LESSON_CATALOG.md'), out.join('\n'));
console.log('Wrote catalogue for ' + LESSONS.length + ' lessons.');
