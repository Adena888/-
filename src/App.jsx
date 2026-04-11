import { useState, useEffect } from 'react'
import { sb } from './supabase.js'

const CYCLES = [{l:'不循環',v:0},{l:'每日',v:1},{l:'每週',v:7},{l:'每兩週',v:14},{l:'每月',v:30}]
const PRESET_COLORS = ['#B8846A','#7A9BAF','#8AAF8A','#B8954A','#A08AAF','#A07890','#7A9E9F','#B8A86A']
const C = {bg:'#F5EFE6',surf:'#FDF8F2',card:'#FFFCF8',bdr:'#E2D5C8',rose:'#B8846A',blue:'#7A9BAF',grn:'#8AAF8A',warn:'#B8954A',danger:'#B5654A',muted:'#9E8E82',txt:'#4A3F35'}
const BDR = '1px solid '+C.bdr
const EMPTY = {title:'',cat:'',due:'',cycle:0,note:''}

function iso(d){return d.toISOString().split('T')[0]}
function today(){return iso(new Date())}
function addD(s,n){const d=new Date(s);d.setDate(d.getDate()+n);return iso(d)}
function dLeft(s){return Math.ceil((new Date(s)-new Date(today()))/86400000)}
function cname(v){return CYCLES.find(c=>c.v==v)?.l||''}
function dmeta(s){const d=dLeft(s);if(d<0)return{t:'逾期'+Math.abs(d)+'天',c:C.danger};if(d===0)return{t:'今天到期',c:C.warn};if(d===1)return{t:'明天到期',c:C.warn};return{t:d+'天後',c:C.muted}}

function Pill({cat,cc}){const c=cc[cat]||'#999';return <span style={{fontSize:11,padding:'2px 8px',borderRadius:20,background:c+'22',color:c,fontWeight:500}}>{cat}</span>}

export default function App(){
  const [tasks,setTasks]=useState([])
  const [cats,setCats]=useState([])
  const [catColors,setCatColors]=useState({})
  const [loading,setLoading]=useState(true)
  const [view,setView]=useState('list')
  const [fcat,setFcat]=useState('全部')
  const [cal,setCal]=useState(new Date())
  const [eid,setEid]=useState(null)
  const [detail,setDetail]=useState(null)
  const [form,setForm]=useState(EMPTY)
  const [showCatMgr,setShowCatMgr]=useState(false)
  const [newCatName,setNewCatName]=useState('')
  const [newCatColor,setNewCatColor]=useState(PRESET_COLORS[0])
  const [editCat,setEditCat]=useState(null)

  // 載入資料
  useEffect(()=>{
    async function load(){
      const [{data:td},{data:cd}] = await Promise.all([
        sb.from('tasks').select('*').order('due'),
        sb.from('categories').select('*').order('sort_order')
      ])
      if(td) setTasks(td)
      if(cd){
        setCats(cd.map(c=>c.name))
        const map={}; cd.forEach(c=>map[c.name]=c.color); setCatColors(map)
        if(cd.length>0) setForm(f=>({...f,cat:cd[0].name,due:today()}))
      }
      setLoading(false)
    }
    load()
  },[])

  function upd(k){return e=>setForm(f=>({...f,[k]:e.target.value}))}

  function goView(v){
    if(v!=='add'){setEid(null);setForm({...EMPTY,cat:cats[0]||'',due:today()})}
    setView(v)
  }

  async function toggleDone(id){
    const t=tasks.find(x=>x.id===id);if(!t)return
    const update=(!t.done&&t.cycle>0)?{due:addD(t.due,t.cycle)}:{done:!t.done}
    const{data}=await sb.from('tasks').update(update).eq('id',id).select().single()
    if(data)setTasks(prev=>prev.map(x=>x.id===id?data:x))
  }

  async function delTask(id){
    if(!confirm('確定要刪除？'))return
    await sb.from('tasks').delete().eq('id',id)
    setTasks(prev=>prev.filter(x=>x.id!==id))
  }

  function startEdit(t){
    setForm({title:t.title,cat:t.cat,due:t.due,cycle:t.cycle,note:t.note})
    setEid(t.id);setView('add')
  }

  async function saveForm(){
    if(!form.title.trim())return
    const payload={...form,cycle:Number(form.cycle)}
    if(eid){
      const{data}=await sb.from('tasks').update(payload).eq('id',eid).select().single()
      if(data)setTasks(prev=>prev.map(x=>x.id===eid?data:x))
      setEid(null)
    }else{
      const{data}=await sb.from('tasks').insert([payload]).select().single()
      if(data)setTasks(prev=>[...prev,data])
    }
    setForm({...EMPTY,cat:cats[0]||'',due:today()})
    goView('list')
  }

  // 分類管理
  async function addCat(){
    const name=newCatName.trim()
    if(!name||cats.includes(name))return
    const order=cats.length+1
    const{data}=await sb.from('categories').insert([{name,color:newCatColor,sort_order:order}]).select().single()
    if(data){
      setCats(prev=>[...prev,data.name])
      setCatColors(prev=>({...prev,[data.name]:data.color}))
    }
    setNewCatName('')
  }

  async function deleteCat(cat){
    if(!confirm(`刪除「${cat}」分類？`))return
    await sb.from('categories').delete().eq('name',cat)
    setCats(prev=>prev.filter(c=>c!==cat))
    setCatColors(prev=>{const n={...prev};delete n[cat];return n})
  }

  async function saveEditCat(){
    if(!editCat)return
    const newName=editCat.newName.trim()
    if(!newName)return
    await sb.from('categories').update({name:newName,color:editCat.color}).eq('name',editCat.orig)
    if(newName!==editCat.orig){
      // 更新所有任務的分類名稱
      await sb.from('tasks').update({cat:newName}).eq('cat',editCat.orig)
      setCats(prev=>prev.map(c=>c===editCat.orig?newName:c))
      setCatColors(prev=>{const n={...prev};n[newName]=editCat.color;delete n[editCat.orig];return n})
      setTasks(prev=>prev.map(t=>t.cat===editCat.orig?{...t,cat:newName}:t))
    }else{
      setCatColors(prev=>({...prev,[editCat.orig]:editCat.color}))
    }
    setEditCat(null)
  }

  const td=today()
  const doneCnt=tasks.filter(t=>t.done).length
  const pending=tasks.filter(t=>!t.done)
  const urgent=pending.filter(t=>dLeft(t.due)<=2).sort((a,b)=>dLeft(a.due)-dLeft(b.due))
  const overdue=pending.filter(t=>dLeft(t.due)<0).length
  const filtered=tasks.filter(t=>fcat==='全部'||t.cat===fcat).sort((a,b)=>new Date(a.due)-new Date(b.due))
  const cy=cal.getFullYear(),cm=cal.getMonth()
  const calCells=[]
  for(let i=0;i<new Date(cy,cm,1).getDay();i++)calCells.push(null)
  for(let i=1;i<=new Date(cy,cm+1,0).getDate();i++)calCells.push(i)
  const calDots=d=>{const ds=cy+'-'+String(cm+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');return tasks.filter(t=>t.due===ds&&!t.done)}
  const mTasks=tasks.filter(t=>{const dt=new Date(t.due);return dt.getFullYear()===cy&&dt.getMonth()===cm&&!t.done}).sort((a,b)=>new Date(a.due)-new Date(b.due))
  const nowLbl=new Date().toLocaleDateString('zh-TW',{year:'numeric',month:'long',day:'numeric',weekday:'long'})

  if(loading)return(
    <div style={{background:C.bg,minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',color:C.muted,fontSize:14}}>載入中...</div>
  )

  return(
    <div style={{background:C.bg,color:C.txt,minHeight:'100vh',fontFamily:'system-ui,sans-serif',paddingBottom:80}}>

      {/* header */}
      <div style={{background:C.surf,borderBottom:BDR,padding:'16px 20px',display:'flex',alignItems:'center',justifyContent:'space-between',position:'sticky',top:0,zIndex:10}}>
        <div>
          <div style={{fontSize:16,fontWeight:600,color:C.rose,letterSpacing:'0.05em'}}>◦ 我的任務</div>
          <div style={{fontSize:12,color:C.muted,marginTop:2}}>{nowLbl}</div>
        </div>
        <div style={{display:'flex',alignItems:'center',gap:12}}>
          <button onClick={()=>setShowCatMgr(true)} style={{background:'none',border:BDR,borderRadius:8,padding:'5px 10px',fontSize:12,color:C.muted,cursor:'pointer'}}>⊞ 分類</button>
          <div style={{textAlign:'right',fontSize:12,color:C.muted}}>
            <div style={{fontSize:18,fontWeight:600,color:C.rose}}>{doneCnt}</div>已完成
          </div>
        </div>
      </div>

      {/* nav */}
      <div style={{display:'flex',background:C.surf,borderBottom:BDR,padding:'0 16px',position:'sticky',top:57,zIndex:9}}>
        {[['list','待辦清單'],['cal','行事曆']].map(([v,l])=>(
          <button key={v} onClick={()=>goView(v)} style={{padding:'10px 18px',fontSize:13,background:'none',border:'none',borderBottom:view===v?'2px solid '+C.rose:'2px solid transparent',color:view===v?C.rose:C.muted,fontWeight:view===v?600:400,cursor:'pointer'}}>{l}</button>
        ))}
      </div>

      <div style={{padding:16}}>

        {/* LIST */}
        {view==='list'&&<>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:10,marginBottom:16}}>
            {[[pending.length,C.rose,'待辦中'],[urgent.length,C.warn,'即將到期'],[overdue,C.danger,'已逾期']].map(([n,c,l],i)=>(
              <div key={i} style={{background:C.card,border:BDR,borderRadius:12,padding:12,textAlign:'center'}}>
                <div style={{fontSize:22,fontWeight:600,color:c}}>{n}</div>
                <div style={{fontSize:11,color:C.muted,marginTop:2}}>{l}</div>
              </div>
            ))}
          </div>

          {urgent.length>0&&(
            <div style={{background:C.card,border:'1px solid '+C.danger+'44',borderRadius:12,padding:'12px 14px',marginBottom:16}}>
              <div style={{fontSize:12,color:C.danger,fontWeight:600,marginBottom:8}}>⚑ 需要注意</div>
              {urgent.map(t=>{const dm=dmeta(t.due);return(
                <div key={t.id} style={{display:'flex',alignItems:'center',gap:8,marginBottom:6}}>
                  <Pill cat={t.cat} cc={catColors}/><span style={{fontSize:13,flex:1}}>{t.title}</span><span style={{fontSize:12,color:dm.c}}>{dm.t}</span>
                </div>
              )})}
            </div>
          )}

          <div style={{display:'flex',gap:8,overflowX:'auto',paddingBottom:8,marginBottom:12}}>
            {['全部',...cats].map(c=>{const col=catColors[c]||C.muted,on=fcat===c;return(
              <button key={c} onClick={()=>setFcat(c)} style={{padding:'5px 14px',borderRadius:20,fontSize:12,border:'1px solid '+(on?col:C.bdr),background:on?col+'22':'none',color:on?col:C.muted,fontWeight:on?600:400,cursor:'pointer',whiteSpace:'nowrap'}}>{c}</button>
            )})}
          </div>

          {!filtered.length&&<div style={{textAlign:'center',color:C.muted,marginTop:48,fontSize:14}}>此分類暫無任務 ✦</div>}
          {filtered.map(t=>{const dm=dmeta(t.due);return(
            <div key={t.id} style={{background:C.card,border:BDR,borderRadius:12,padding:'12px 14px',marginBottom:10,opacity:t.done?0.5:1}}>
              <div style={{display:'flex',alignItems:'center',gap:8}}>
                <div onClick={()=>toggleDone(t.id)} style={{width:20,height:20,borderRadius:6,border:'2px solid '+(t.done?C.grn:C.bdr),background:t.done?C.grn+'33':'none',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,cursor:'pointer'}}>
                  {t.done&&<span style={{fontSize:12,color:C.grn}}>✓</span>}
                </div>
                <span onClick={()=>setDetail(t)} style={{fontSize:14,fontWeight:500,flex:1,textDecoration:t.done?'line-through':'none',color:t.done?C.muted:C.txt,cursor:'pointer'}}>{t.title}</span>
                {t.cycle>0&&<span style={{fontSize:11,padding:'2px 8px',borderRadius:20,background:C.blue+'22',color:C.blue}}>↻ {cname(t.cycle)}</span>}
              </div>
              <div style={{display:'flex',alignItems:'center',gap:8,marginTop:8,paddingLeft:28}}>
                <Pill cat={t.cat} cc={catColors}/>
                <span style={{fontSize:12,color:dm.c,flex:1}}>{dm.t}</span>
                <button onClick={()=>startEdit(t)} style={{background:'none',border:'none',fontSize:13,color:C.muted,cursor:'pointer',padding:'0 6px'}}>編輯</button>
                <button onClick={()=>delTask(t.id)} style={{background:'none',border:'none',fontSize:13,color:C.danger,cursor:'pointer',padding:'0 6px'}}>刪除</button>
              </div>
            </div>
          )})}
        </>}

        {/* CALENDAR */}
        {view==='cal'&&<>
          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:12}}>
            <button onClick={()=>setCal(new Date(cy,cm-1))} style={{background:'none',border:'none',fontSize:20,color:C.muted,cursor:'pointer',padding:'4px 10px'}}>‹</button>
            <span style={{fontSize:15,fontWeight:600}}>{cy}年 {cm+1}月</span>
            <button onClick={()=>setCal(new Date(cy,cm+1))} style={{background:'none',border:'none',fontSize:20,color:C.muted,cursor:'pointer',padding:'4px 10px'}}>›</button>
          </div>
          <div style={{display:'grid',gridTemplateColumns:'repeat(7,1fr)',gap:4}}>
            {['日','一','二','三','四','五','六'].map(d=><div key={d} style={{textAlign:'center',fontSize:11,color:C.muted,padding:'4px 0'}}>{d}</div>)}
            {calCells.map((d,i)=>{
              if(!d)return <div key={'e'+i}/>
              const ds=cy+'-'+String(cm+1).padStart(2,'0')+'-'+String(d).padStart(2,'0')
              const isTd=ds===td,dots=calDots(d)
              return(
                <div key={d} style={{minHeight:42,borderRadius:8,padding:'4px 2px',display:'flex',flexDirection:'column',alignItems:'center',background:isTd?C.rose+'18':'none',border:isTd?'1px solid '+C.rose+'44':'1px solid transparent'}}>
                  <span style={{fontSize:12,color:isTd?C.rose:C.txt,fontWeight:isTd?600:400}}>{d}</span>
                  {dots.slice(0,2).map((t,j)=><div key={j} style={{width:6,height:6,borderRadius:3,background:catColors[t.cat]||'#999',marginTop:2}}/>)}
                  {dots.length>2&&<div style={{fontSize:9,color:C.muted}}>+{dots.length-2}</div>}
                </div>
              )
            })}
          </div>
          <div style={{fontSize:13,color:C.muted,margin:'20px 0 10px'}}>本月任務</div>
          {!mTasks.length&&<div style={{textAlign:'center',color:C.muted,marginTop:16,fontSize:14}}>本月無待辦任務 ✦</div>}
          {mTasks.map(t=>{const dm=dmeta(t.due);return(
            <div key={t.id} style={{background:C.card,border:BDR,borderRadius:12,padding:'12px 14px',marginBottom:10}}>
              <div style={{display:'flex',alignItems:'center',gap:8}}><Pill cat={t.cat} cc={catColors}/><span style={{fontSize:13,flex:1}}>{t.title}</span><span style={{fontSize:12,color:dm.c}}>{t.due.slice(5)}</span></div>
            </div>
          )})}
        </>}

        {/* ADD/EDIT */}
        {view==='add'&&(
          <div style={{background:C.card,border:BDR,borderRadius:14,padding:'20px 16px'}}>
            <div style={{fontSize:15,fontWeight:600,marginBottom:16}}>{eid?'編輯任務':'新增任務'}</div>
            <label style={{fontSize:12,color:C.muted,marginBottom:6,display:'block'}}>任務名稱</label>
            <input style={{width:'100%',background:C.surf,border:BDR,borderRadius:8,padding:'9px 12px',color:C.txt,fontSize:14,marginBottom:14,boxSizing:'border-box'}} value={form.title} onChange={upd('title')} placeholder="輸入任務名稱..."/>
            <label style={{fontSize:12,color:C.muted,marginBottom:6,display:'block'}}>分類</label>
            <select style={{width:'100%',background:C.surf,border:BDR,borderRadius:8,padding:'9px 12px',color:C.txt,fontSize:14,marginBottom:14}} value={form.cat} onChange={upd('cat')}>
              {cats.map(c=><option key={c} value={c}>{c}</option>)}
            </select>
            <label style={{fontSize:12,color:C.muted,marginBottom:6,display:'block'}}>截止日期</label>
            <input type="date" style={{width:'100%',background:C.surf,border:BDR,borderRadius:8,padding:'9px 12px',color:C.txt,fontSize:14,marginBottom:14,boxSizing:'border-box'}} value={form.due} onChange={upd('due')}/>
            <label style={{fontSize:12,color:C.muted,marginBottom:6,display:'block'}}>循環週期</label>
            <select style={{width:'100%',background:C.surf,border:BDR,borderRadius:8,padding:'9px 12px',color:C.txt,fontSize:14,marginBottom:14}} value={form.cycle} onChange={upd('cycle')}>
              {CYCLES.map(c=><option key={c.v} value={c.v}>{c.l}</option>)}
            </select>
            <label style={{fontSize:12,color:C.muted,marginBottom:6,display:'block'}}>備註（選填）</label>
            <input style={{width:'100%',background:C.surf,border:BDR,borderRadius:8,padding:'9px 12px',color:C.txt,fontSize:14,marginBottom:14,boxSizing:'border-box'}} value={form.note} onChange={upd('note')} placeholder="備註..."/>
            <button onClick={saveForm} style={{width:'100%',padding:11,borderRadius:10,background:C.rose,border:'none',color:'#fff',fontSize:14,fontWeight:600,cursor:'pointer'}}>儲存任務</button>
            <button onClick={()=>goView('list')} style={{width:'100%',padding:11,borderRadius:10,background:'none',border:BDR,color:C.muted,fontSize:14,cursor:'pointer',marginTop:8}}>取消</button>
          </div>
        )}
      </div>

      {view!=='add'&&(
        <button onClick={()=>goView('add')} style={{position:'fixed',bottom:24,right:20,width:52,height:52,borderRadius:26,background:C.rose,border:'none',color:'#fff',fontSize:28,display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',zIndex:20}}>+</button>
      )}

      {/* DETAIL MODAL */}
      {detail&&(
        <div onClick={()=>setDetail(null)} style={{position:'fixed',top:0,left:0,right:0,bottom:0,background:'rgba(0,0,0,0.18)',display:'flex',alignItems:'flex-end',zIndex:50}}>
          <div onClick={e=>e.stopPropagation()} style={{background:C.card,borderRadius:'16px 16px 0 0',padding:20,width:'100%',maxHeight:'60vh',overflowY:'auto'}}>
            <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:12}}>
              <Pill cat={detail.cat} cc={catColors}/>
              {detail.cycle>0&&<span style={{fontSize:11,padding:'2px 8px',borderRadius:20,background:C.blue+'22',color:C.blue}}>↻ {cname(detail.cycle)}</span>}
            </div>
            <div style={{fontSize:17,fontWeight:600,marginBottom:8}}>{detail.title}</div>
            {detail.note&&<div style={{fontSize:13,color:C.muted,marginBottom:8}}>{detail.note}</div>}
            <div style={{fontSize:13,color:dmeta(detail.due).c,marginBottom:16}}>{detail.due} · {dmeta(detail.due).t}</div>
            <div style={{display:'flex',gap:8}}>
              <button onClick={()=>{toggleDone(detail.id);setDetail(null)}} style={{flex:1,padding:11,borderRadius:10,background:C.rose,border:'none',color:'#fff',fontSize:14,fontWeight:600,cursor:'pointer'}}>{detail.done?'重新開啟':'標記完成'}</button>
              <button onClick={()=>setDetail(null)} style={{flex:1,padding:11,borderRadius:10,background:'none',border:BDR,color:C.muted,fontSize:14,cursor:'pointer'}}>關閉</button>
            </div>
          </div>
        </div>
      )}

      {/* 分類管理 MODAL */}
      {showCatMgr&&(
        <div onClick={()=>{setShowCatMgr(false);setEditCat(null)}} style={{position:'fixed',top:0,left:0,right:0,bottom:0,background:'rgba(0,0,0,0.18)',display:'flex',alignItems:'flex-end',zIndex:50}}>
          <div onClick={e=>e.stopPropagation()} style={{background:C.card,borderRadius:'16px 16px 0 0',padding:20,width:'100%',maxHeight:'80vh',overflowY:'auto'}}>
            <div style={{fontSize:15,fontWeight:600,marginBottom:16}}>分類管理</div>

            {cats.map(cat=>(
              <div key={cat} style={{display:'flex',alignItems:'center',gap:8,marginBottom:10}}>
                {editCat?.orig===cat?(
                  <>
                    <input value={editCat.newName} onChange={e=>setEditCat(ec=>({...ec,newName:e.target.value}))} style={{flex:1,background:C.surf,border:BDR,borderRadius:8,padding:'7px 10px',color:C.txt,fontSize:13}}/>
                    <input type="color" value={editCat.color} onChange={e=>setEditCat(ec=>({...ec,color:e.target.value}))} style={{width:32,height:32,border:'none',borderRadius:6,cursor:'pointer',padding:2}}/>
                    <button onClick={saveEditCat} style={{background:C.rose,border:'none',borderRadius:8,padding:'6px 12px',color:'#fff',fontSize:12,cursor:'pointer'}}>存</button>
                    <button onClick={()=>setEditCat(null)} style={{background:'none',border:BDR,borderRadius:8,padding:'6px 10px',color:C.muted,fontSize:12,cursor:'pointer'}}>取消</button>
                  </>
                ):(
                  <>
                    <div style={{width:12,height:12,borderRadius:6,background:catColors[cat]||'#999',flexShrink:0}}/>
                    <span style={{fontSize:14,flex:1}}>{cat}</span>
                    <button onClick={()=>setEditCat({orig:cat,newName:cat,color:catColors[cat]||'#999'})} style={{background:'none',border:BDR,borderRadius:8,padding:'5px 10px',color:C.muted,fontSize:12,cursor:'pointer'}}>改名</button>
                    <button onClick={()=>deleteCat(cat)} style={{background:'none',border:'none',color:C.danger,fontSize:12,cursor:'pointer',padding:'5px 6px'}}>刪除</button>
                  </>
                )}
              </div>
            ))}

            <div style={{borderTop:BDR,paddingTop:14,marginTop:8}}>
              <div style={{fontSize:12,color:C.muted,marginBottom:8}}>新增分類</div>
              <div style={{display:'flex',gap:8}}>
                <input value={newCatName} onChange={e=>setNewCatName(e.target.value)} onKeyDown={e=>e.key==='Enter'&&addCat()} placeholder="分類名稱" style={{flex:1,background:C.surf,border:BDR,borderRadius:8,padding:'8px 10px',color:C.txt,fontSize:13}}/>
                <input type="color" value={newCatColor} onChange={e=>setNewCatColor(e.target.value)} style={{width:40,height:38,border:'none',borderRadius:8,cursor:'pointer',padding:2}}/>
                <button onClick={addCat} style={{background:C.rose,border:'none',borderRadius:8,padding:'8px 14px',color:'#fff',fontSize:13,fontWeight:600,cursor:'pointer'}}>新增</button>
              </div>
            </div>

            <button onClick={()=>{setShowCatMgr(false);setEditCat(null)}} style={{width:'100%',padding:11,borderRadius:10,background:'none',border:BDR,color:C.muted,fontSize:14,cursor:'pointer',marginTop:16}}>關閉</button>
          </div>
        </div>
      )}
    </div>
  )
}