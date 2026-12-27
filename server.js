require("dotenv").config();
const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const nodemailer = require("nodemailer");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "site.json");
fs.mkdirSync(DATA_DIR, { recursive: true });

const starter = {
  articles: [{
    id: "welcome-to-cinesight",
    title: "A place for looking closer",
    subtitle: "An independent journal of cinema, criticism and curiosity.",
    author: "The cINeSight editors",
    category: "EDITOR'S NOTE",
    image: "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1800&q=85",
    body: "cINeSight is a home for considered film writing. Reviews, essays and conversations about the images that stay with us.\\n\\nThis is the beginning. Replace this welcome note with your first article from the private editor.",
    publishedAt: new Date().toISOString(),
    featured: true
  }],
  subscribers: []
};
if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify(starter, null, 2));
const readDB = () => JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
const writeDB = db => fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: false }));
app.use(session({
  secret: process.env.SESSION_SECRET || "change-this-session-secret-before-deploying",
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 8*60*60*1000 }
}));
app.use(express.static(path.join(__dirname, "public")));

const requireAdmin = (req,res,next) => req.session.admin ? next() : res.status(401).json({error:"Please sign in first."});
const clean = v => String(v || "").trim();
const safeId = () => crypto.randomBytes(8).toString("hex");

app.get("/api/articles", (req,res) => {
  const db=readDB();
  res.json(db.articles.sort((a,b)=>new Date(b.publishedAt)-new Date(a.publishedAt)));
});
app.get("/api/articles/:id", (req,res) => {
  const article=readDB().articles.find(a=>a.id===req.params.id);
  if(!article) return res.status(404).json({error:"Article not found"});
  res.json(article);
});
app.post("/api/login", (req,res) => {
  const password=process.env.ADMIN_PASSWORD;
  if(!password) return res.status(503).json({error:"Set ADMIN_PASSWORD in your environment before using the editor."});
  const supplied=Buffer.from(clean(req.body.password)), expected=Buffer.from(password);
  if(supplied.length!==expected.length || !crypto.timingSafeEqual(supplied,expected)) return res.status(401).json({error:"That password did not match."});
  req.session.admin=true; res.json({ok:true});
});
app.post("/api/logout", requireAdmin, (req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get("/api/session", (req,res)=>res.json({authenticated:!!req.session.admin}));
app.post("/api/articles", requireAdmin, (req,res) => {
  const {title,subtitle,author,category,image,body,featured}=req.body;
  if(!clean(title)||!clean(body)) return res.status(400).json({error:"A title and article text are required."});
  const db=readDB();
  const article={id:safeId(),title:clean(title),subtitle:clean(subtitle),author:clean(author)||"cINeSight",category:clean(category)||"REVIEW",image:clean(image),body:clean(body),publishedAt:new Date().toISOString(),featured:!!featured};
  db.articles.unshift(article); db.articles.forEach(a=>a.featured=false); article.featured=!!featured; writeDB(db);
  sendNotifications(article).catch(err=>console.error("Notification error:",err.message));
  res.status(201).json(article);
});
app.put("/api/articles/:id", requireAdmin, (req,res) => {
  const db=readDB(), article=db.articles.find(a=>a.id===req.params.id);
  if(!article) return res.status(404).json({error:"Article not found"});
  for(const key of ["title","subtitle","author","category","image","body"]) if(req.body[key]!==undefined) article[key]=clean(req.body[key]);
  if(req.body.featured){db.articles.forEach(a=>a.featured=false);article.featured=true;}
  writeDB(db); res.json(article);
});
app.delete("/api/articles/:id", requireAdmin, (req,res) => {
  const db=readDB(); db.articles=db.articles.filter(a=>a.id!==req.params.id); writeDB(db); res.json({ok:true});
});
app.post("/api/subscribe", async (req,res) => {
  const email=clean(req.body.email).toLowerCase();
  const notifications=!!req.body.notifications;
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({error:"Enter a valid email address."});
  const db=readDB();
  const existing=db.subscribers.find(s=>s.email===email);
  if(existing){existing.notifications=notifications;existing.active=true;}
  else db.subscribers.push({email,notifications,active:true,createdAt:new Date().toISOString()});
  writeDB(db);
  res.json({ok:true,message:notifications?"You're on the list. New-article emails are enabled.":"You're following cINeSight. Email notifications are off."});
});
app.get("/unsubscribe", (req,res) => {
  const token=clean(req.query.email).toLowerCase();
  const db=readDB(); const sub=db.subscribers.find(s=>s.email===token);
  if(sub){sub.notifications=false;sub.active=false;writeDB(db);}
  res.sendFile(path.join(__dirname,"public","unsubscribed.html"));
});

async function sendNotifications(article){
  const host=process.env.SMTP_HOST, user=process.env.SMTP_USER, pass=process.env.SMTP_PASS;
  if(!host||!user||!pass) return;
  const recipients=readDB().subscribers.filter(s=>s.active&&s.notifications);
  if(!recipients.length) return;
  const transporter=nodemailer.createTransport({host,port:Number(process.env.SMTP_PORT||587),secure:process.env.SMTP_SECURE==="true",auth:{user,pass}});
  const origin=process.env.SITE_URL||`http://localhost:${PORT}`;
  await transporter.sendMail({
    from:process.env.MAIL_FROM||user,
    to:process.env.MAIL_FROM||user,
    bcc:recipients.map(s=>s.email),
    subject:`New on cINeSight: ${article.title}`,
    text:`${article.title}\\n${article.subtitle}\\n\\nBy ${article.author}\\n\\n${origin}/article.html?id=${article.id}\\n\\nTo stop email notifications, visit ${origin}/unsubscribe?email=YOUR_EMAIL`,
    html:`<h1>${article.title}</h1><p>${article.subtitle}</p><p>By ${article.author}</p><p><a href="${origin}/article.html?id=${article.id}">Read the article</a></p><p>To stop notifications, reply to this email or contact the site owner.</p>`
  });
}
app.get("*",(req,res)=>res.sendFile(path.join(__dirname,"public","index.html")));
app.listen(PORT,()=>console.log(`cINeSight is running on http://localhost:${PORT}`));
