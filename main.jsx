
import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Film, Sparkles, Upload, Download, Clapperboard, Image as ImageIcon, Clock3, WandSparkles, AlertCircle, CheckCircle2, LoaderCircle } from 'lucide-react';
import './style.css';\nif ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));

const API = import.meta.env.VITE_API_BASE || 'http://localhost:8787';
function App() {
  const [prompt,setPrompt]=useState('');
  const [minutes,setMinutes]=useState('1');
  const [style,setStyle]=useState('3D');
  const [aspect,setAspect]=useState('16:9');
  const [images,setImages]=useState([]);
  const [job,setJob]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [health,setHealth]=useState(null);
  const previews=useMemo(()=>images.map(f=>({name:f.name,url:URL.createObjectURL(f)})),[images]);

  useEffect(()=>{ fetch(`${API}/api/health`).then(r=>r.json()).then(setHealth).catch(()=>setHealth({ok:false})); },[]);
  useEffect(()=>()=>previews.forEach(p=>URL.revokeObjectURL(p.url)),[previews]);
  useEffect(()=>{
    if(!job?.jobId || job.status==='completed' || job.status==='failed') return;
    const timer=setInterval(async()=>{
      try { const r=await fetch(`${API}/api/jobs/${job.jobId}`); const d=await r.json(); setJob(v=>({...v,...d})); if(['completed','failed'].includes(d.status)) setBusy(false); }
      catch { setError('स्टेटस चेक नहीं हो पाया। इंटरनेट कनेक्शन जाँचें।'); }
    },5000);
    return ()=>clearInterval(timer);
  },[job?.jobId,job?.status]);

  async function generate(e){
    e.preventDefault(); setError(''); setJob(null);
    if(prompt.trim().length<12){setError('कहानी का प्रॉम्प्ट थोड़ा और विस्तार से लिखें।');return;}
    const fd=new FormData(); fd.append('prompt',prompt); fd.append('minutes',minutes); fd.append('style',style); fd.append('aspect',aspect);
    images.forEach(f=>fd.append('images',f));
    setBusy(true);
    try{
      const r=await fetch(`${API}/api/generate`,{method:'POST',body:fd});
      const d=await r.json();
      if(!r.ok) throw new Error(d.error||'Request failed');
      setJob(d);
    }catch(err){setError(err.message);setBusy(false);}
  }
  const statusText=job?.status==='completed'?'वीडियो तैयार है':job?.status==='failed'?'जनरेशन में समस्या आई':job?.status==='queued'?'कतार में है':job?.status||'';
  return <div className="app">
    <header className="top"><div className="brand"><div className="logo"><Film size={22}/></div><div><b>AI VIDEO STUDIO</b><small>CREATE • ANIMATE • TELL STORIES</small></div></div><span className={`pill ${health?.providerConfigured?'good':'warn'}`}>{health?.providerConfigured?'AI API Connected':'API Setup Required'}</span></header>
    <main>
      <section className="hero"><div className="eyebrow"><Sparkles size={15}/> YOUR AI FILM STUDIO</div><h1>एक Prompt से<br/><em>पूरी कहानी का वीडियो।</em></h1><p>अपनी कहानी लिखें, रेफरेंस फोटो जोड़ें और AI से कई सीन वाली एनिमेटेड वीडियो तैयार करें।</p></section>
      <div className="workspace">
        <form className="panel form" onSubmit={generate}>
          <div className="section-title"><WandSparkles/><div><b>नया वीडियो बनाएँ</b><small>अपनी कहानी और स्टाइल चुनें</small></div></div>
          <label>आपकी कहानी / वीडियो प्रॉम्प्ट</label>
          <textarea value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="उदाहरण: एक छोटा बहादुर खरगोश जंगल में खोए हुए बच्चे की मदद करता है। कहानी में शुरुआत में रहस्य, बीच में रोमांच और अंत में खुशी हो..." rows="6"/>
          <div className="field-grid">
            <div><label>Animation Style</label><select value={style} onChange={e=>setStyle(e.target.value)}><option>3D</option><option>2D</option><option>Cinematic</option></select></div>
            <div><label>वीडियो अवधि</label><select value={minutes} onChange={e=>setMinutes(e.target.value)}><option value="1">1 मिनट</option><option value="2">2 मिनट</option><option value="5">5 मिनट</option><option value="8">8 मिनट</option><option value="10">10 मिनट</option></select></div>
            <div><label>Aspect Ratio</label><select value={aspect} onChange={e=>setAspect(e.target.value)}><option value="16:9">16:9 YouTube</option><option value="9:16">9:16 Shorts</option></select></div>
          </div>
          <div className="upload-box"><div className="upload-head"><div><ImageIcon size={18}/><b>Character / Reference Photos</b></div><small>{images.length}/7</small></div><p>अधिकतम 7 फोटो · PNG, JPG, WEBP · हर फोटो 10MB तक</p>
            <label className="upload-btn"><Upload size={17}/> फोटो चुनें<input type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={e=>setImages(Array.from(e.target.files||[]).slice(0,7))}/></label>
            {!!previews.length&&<div className="previews">{previews.map((p,i)=><div className="preview" key={p.url}><img src={p.url}/><button type="button" onClick={()=>setImages(v=>v.filter((_,n)=>n!==i))}>×</button></div>)}</div>}
          </div>
          <div className="notice"><AlertCircle size={17}/><span>वीडियो छोटे AI क्लिप से बनेगा और बाद में अपने आप जुड़ेगा। 10 मिनट के लिए लगभग 120 सीन बनेंगे; इसमें समय और API क्रेडिट लग सकते हैं।</span></div>
          {error&&<div className="error"><AlertCircle size={17}/>{error}</div>}
          <button className="generate" disabled={busy}><Sparkles size={19}/>{busy?'वीडियो बन रहा है…':'Generate Full Video'}</button>
        </form>
        <aside className="side">
          <div className="panel status"><div className="section-title"><Clapperboard/><div><b>Generation Status</b><small>आपकी वीडियो की स्थिति</small></div></div>
            {!job?<div className="empty"><div className="empty-icon"><Film size={30}/></div><b>आपकी अगली कहानी यहाँ होगी</b><p>प्रॉम्प्ट लिखकर Generate दबाएँ।</p></div>:<><div className="status-line"><span className="dot"/>{statusText}</div><div className="progress"><i style={{width:`${job.progress||0}%`}}/></div><div className="progress-label"><span>{job.progress||0}%</span><span>{job.estimatedClips?`${job.estimatedClips} clips`:''}</span></div>{job.status==='completed'&&<a className="download" href={`${API}${job.videoUrl}`} download><Download size={18}/> MP4 डाउनलोड करें</a>}{job.status==='failed'&&<p className="error">{job.error}</p>}</>}
          </div>
          <div className="panel tips"><b>स्टूडियो में शामिल</b><div><CheckCircle2/> Text-to-Video</div><div><CheckCircle2/> Image-to-Video</div><div><CheckCircle2/> 2D / 3D Prompt Style</div><div><CheckCircle2/> Auto Scene Stitching</div><div><CheckCircle2/> Mobile-friendly PWA</div></div>
        </aside>
      </div>
      <footer>AI VIDEO STUDIO <span>•</span> Built for creators</footer>
    </main>
  </div>
}
createRoot(document.getElementById('root')).render(<App/>);
