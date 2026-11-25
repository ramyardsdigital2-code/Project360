const express = require('express'), http = require('http'), { Server } = require('socket.io');
const { DatabaseSync: Database } = require('node:sqlite'), bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
const calc = require('./calc');
const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
const db = new Database(process.env.DB_PATH || './project360.db');
const T = {
 academic_projects:['name','subject','project_type','team_members','guide','technology','start_date','submission_date','status','completion'],
 subjects:['name','code','faculty','credits','attended','total_classes','progress'],
 assignments:['title','subject','due_date','priority','status','notes'],
 planner:['title','subject','date','time','duration','status'],
 exams:['title','subject','date','time','marks','max_marks','status']
};
const NUM=['completion','credits','attended','total_classes','progress','duration','marks','max_marks'];
db.exec(`CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE, password TEXT, role TEXT);` + Object.entries(T).map(([t,f])=>`CREATE TABLE IF NOT EXISTS ${t}(id INTEGER PRIMARY KEY, owner INTEGER NOT NULL, ${f.map(c=>c+(NUM.includes(c)?' REAL':' TEXT')).join(',')});`).join(''));
const app = express(), server = http.createServer(app), io = new Server(server);
app.use((req,res,next)=> req.path === "/api/library" && req.method === "POST" ? next() : express.json()(req,res,next)); app.use(express.static(require('node:path').join(__dirname, '../public')));
const wrap = fn => (req, res) => { try { fn(req, res); } catch (e) { res.status(400).json({ error: e.message }); } };
const sign = u => ({ token: jwt.sign({ id: u.id, role: u.role, name: u.name }, SECRET, { expiresIn: '1d' }), name: u.name, role: u.role });
const ROLES = ['Student'];
app.post('/api/register', wrap((req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !/^\S+@\S+\.\S+$/.test(email || '') || (password || '').length < 6) throw new Error('Name, valid email and 6+ char password required');
  if (!ROLES.includes(role)) throw new Error('Invalid role');
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) throw new Error('Email already registered');
  const id = db.prepare('INSERT INTO users(name,email,password,role) VALUES(?,?,?,?)').run(name, email, bcrypt.hashSync(password, 10), role).lastInsertRowid;
  res.json(sign({ id, name, role }));
}));
app.post('/api/login', wrap((req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(req.body.email || '');
  if (!u || !bcrypt.compareSync(req.body.password || '', u.password)) return res.status(401).json({ error: 'Invalid email or password' });
  res.json(sign(u));
}));
const auth = (req, res, next) => { try { req.user = jwt.verify((req.headers.authorization || '').slice(7), SECRET); next(); } catch { res.status(401).json({ error: 'Please log in' }); } };
app.use('/api', auth);
require('./library')(app, db, wrap);
app.get('/api/dashboard',wrap((req,res)=>{
 const get=t=>db.prepare(`SELECT * FROM ${t} WHERE owner=?`).all(req.user.id);
 const subjects=get('subjects'), assignments=get('assignments'), exams=get('exams'), projects=get('academic_projects'), planner=get('planner');
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
 const pending=assignments.filter(x=>x.status!=='Completed'&&x.status!=='Submitted');
 const total=subjects.reduce((n,x)=>n+(x.total_classes||0),0), attended=subjects.reduce((n,x)=>n+(x.attended||0),0);
 res.json({subjects,projects:projects.length,pending:pending.length,upcoming:exams.filter(x=>x.date>=today&&x.status!=='Completed').length,attendance:total?Math.round(attended/total*100):null,deadlines:[...pending.map(x=>({...x,date:x.due_date,kind:'Assignment'})),...exams.filter(x=>x.status!=='Completed').map(x=>({...x,kind:'Exam'})),...planner.filter(x=>x.status!=='Completed').map(x=>({...x,kind:'Study'})),...projects.filter(x=>x.status!=='Completed').map(x=>({...x,title:x.name,date:x.submission_date,kind:'Project'}))].filter(x=>x.date).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,10),today});
}));
app.post('/api/cocomo', wrap((req, res) => res.json(calc.cocomo(req.body))));
app.post('/api/cpm', wrap((req, res) => res.json(calc.cpm(req.body.activities || []))));
app.post('/api/pert', wrap((req, res) => res.json(calc.pert(req.body))));
const check=(t,b)=>{
 if(!String(b[T[t][0]]||'').trim())throw Error('Name or title is required');
 const values=T[t].map(c=>{if(!NUM.includes(c))return String(b[c]??'').trim().slice(0,2000);if(b[c]===''||b[c]==null)return null;const n=Number(b[c]);if(!Number.isFinite(n)||n<0||(['completion','progress'].includes(c)&&n>100))throw Error('Invalid '+c);return n;});
 if(t==='subjects'&&Number(b.attended||0)>Number(b.total_classes||0))throw Error('Attended classes cannot exceed total classes');
 if(t==='exams'&&Number(b.marks||0)>Number(b.max_marks||0))throw Error('Marks cannot exceed maximum marks');return values;
};
for(const t of Object.keys(T)){
 const f=T[t];
 app.get(`/api/${t}`,wrap((req,res)=>res.json(db.prepare(`SELECT * FROM ${t} WHERE owner=? ORDER BY id DESC`).all(req.user.id))));
 app.post(`/api/${t}`,wrap((req,res)=>{const id=db.prepare(`INSERT INTO ${t}(owner,${f}) VALUES(?,${f.map(()=>'?')})`).run(req.user.id,...check(t,req.body)).lastInsertRowid;res.json({id});}));
 app.put(`/api/${t}/:id`,wrap((req,res)=>{const r=db.prepare(`UPDATE ${t} SET ${f.map(c=>c+'=?')} WHERE id=? AND owner=?`).run(...check(t,req.body),req.params.id,req.user.id);if(!r.changes)return res.status(404).json({error:'Record not found'});res.json({ok:true});}));
 app.delete(`/api/${t}/:id`,wrap((req,res)=>{const r=db.prepare(`DELETE FROM ${t} WHERE id=? AND owner=?`).run(req.params.id,req.user.id);if(!r.changes)return res.status(404).json({error:'Record not found'});res.json({ok:true});}));
}
server.listen(process.env.PORT || 3000, () => console.log('Project360 running on port ' + (process.env.PORT || 3000)));
