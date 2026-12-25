'use client';
import {useCallback,useEffect,useState} from 'react';
import {getSupabase} from '@/lib/supabase';
type T={id:string;no:number;name:string;phone:string;service:string;minutes:number;status:string;whatsapp_opt_in:boolean};
type S={id:number;name:string;minutes:number;active?:boolean};
type Q={shop:{name:string;is_open:boolean};services:S[];tokens:T[]};
const statusLabel:Record<string,string>={waiting:'क्यू में',called:'अगली बारी',serving:'सर्विस चल रही है',done:'पूरी हुई',skipped:'स्किप',cancelled:'रद्द'};
export default function Admin(){const db=getSupabase();const[q,setQ]=useState<Q|null>(null),[err,setErr]=useState('');
const load=useCallback(async()=>{const{data,error}=await (db as any).rpc('admin_queue');if(error)setErr(error.message);else setQ(data as Q)},[db]);
useEffect(()=>{void load();const t=setInterval(()=>void load(),3000);return()=>clearInterval(t)},[load]);
async function act(a:string,id?:string){const{error}=await (db as any).rpc('admin_action',{p_action:a,p_id:id??null});if(error)setErr(error.message);await load()}
async function shop(){const{error}=await (db as any).rpc('admin_set_shop_open',{p_open:!q?.shop.is_open});if(error)setErr(error.message);await load()}
async function time(id:number,n:string){const{error}=await (db as any).rpc('admin_update_service',{p_id:id,p_minutes:Number(n)});if(error)setErr(error.message);await load()}
if(!q)return <main style={{padding:24}}>लोड हो रहा है…</main>;
const cur=q.tokens.find(t=>['called','serving'].includes(t.status)),waiting=q.tokens.filter(t=>t.status==='waiting');
const completed=q.tokens.filter(t=>t.status==='done').length;
function wa(t:T){const msg='नमस्ते '+t.name+' जी, आपका Barber Shop टोकन #'+t.no+' है। '+(t.status==='called'?'आपकी बारी आ गई है, कृपया दुकान पर आएँ।':'आपकी बारी नज़दीक आने पर आपको सूचित करेंगे।');return 'https://wa.me/91'+t.phone+'?text='+encodeURIComponent(msg)}
return <main style={{maxWidth:900,margin:'24px auto',padding:20}}>
<h1>Barber Admin Panel</h1>
<section className="ticket" style={{textAlign:'left'}}><h2>दुकान की स्थिति: {q.shop.is_open?'चालू है':'बंद है'}</h2><button onClick={()=>void shop()}>{q.shop.is_open?'दुकान बंद करें':'दुकान चालू करें'}</button></section>
<h2>आज की जानकारी</h2><section className="ticket" style={{display:'flex',gap:24,flexWrap:'wrap',textAlign:'left'}}><b>कुल बुकिंग: {q.tokens.length}</b><b>क्यू में: {waiting.length}</b><b>सर्विस में: {q.tokens.filter(t=>t.status==='serving').length}</b><b>पूरी हुई: {completed}</b></section>
<h2>अभी किसकी बारी है?</h2><section className="ticket" style={{textAlign:'left'}}>{cur?<><h3>टोकन #{cur.no} — {cur.name}</h3><p>मोबाइल: <a href={'tel:'+cur.phone}>{cur.phone}</a></p><p>सर्विस: {cur.service}</p><div className="btns">{cur.status==='called'?<><button onClick={()=>void act('start',cur.id)}>सर्विस शुरू करें</button><button onClick={()=>void act('recall',cur.id)}>फिर से बुलाएँ</button><button onClick={()=>void act('skip',cur.id)}>Skip</button></>:<button onClick={()=>void act('complete',cur.id)}>सर्विस पूरी करें</button>}<button onClick={()=>void act('cancel',cur.id)}>Cancel</button></div></>:<p>अभी कोई ग्राहक नहीं बुलाया गया।</p>}<button disabled={!!cur||!waiting.length} onClick={()=>void act('next')}>Call Next Customer</button></section>
<h2>पूरी Queue और ग्राहक</h2>{q.tokens.length===0?<p>आज अभी कोई बुकिंग नहीं है।</p>:q.tokens.map(t=><section className="row" key={t.id} style={{padding:14,borderBottom:'1px solid #51432c',display:'flex',gap:12,flexWrap:'wrap',alignItems:'center'}}><div style={{flex:'1 1 230px'}}><b>#{t.no} — {t.name}</b><div>मोबाइल: <a href={'tel:'+t.phone}>{t.phone}</a></div><div>{t.service} · {t.minutes} मिनट</div><div>स्थिति: {statusLabel[t.status]||t.status}</div><div>WhatsApp अनुमति: {t.whatsapp_opt_in?'हाँ':'नहीं'}</div></div><div className="btns">{t.whatsapp_opt_in&&<a href={wa(t)} target="_blank" rel="noreferrer"><button type="button">WhatsApp संदेश</button></a>}{t.status==='waiting'&&<><button onClick={()=>void act('skip',t.id)}>Skip</button><button onClick={()=>void act('cancel',t.id)}>Cancel</button></>}</div></section>)}
<section style={{marginTop:24,padding:16,border:'1px solid #b9954b',borderRadius:10}}><h2>Service time settings</h2>{q.services.map(s=><label key={s.id} style={{display:'flex',gap:12,margin:'12px 0'}}>{s.name}<input type="number" min="1" max="240" defaultValue={s.minutes} onBlur={e=>void time(s.id,e.target.value)} style={{width:90}}/>मिनट</label>)}</section>
{err&&<p className="err">{err}</p>}
<p style={{fontSize:12,opacity:.7}}>WhatsApp संदेश बटन ग्राहक की अनुमति होने पर WhatsApp में संदेश तैयार करता है; भेजने के लिए WhatsApp में Send दबाएँ।</p>
</main>}
