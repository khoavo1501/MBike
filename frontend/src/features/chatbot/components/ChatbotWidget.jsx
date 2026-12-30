import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bot, MessageCircle, Plus, RotateCw, Send, Sparkles, X } from 'lucide-react'
import { useAuthStore } from '../../../store/authStore.js'
import { chatbotService } from '../chatbotService.js'

const greeting='Xin chào! Tôi là trợ lý MBike. Tôi có thể giúp bạn tìm hiểu sản phẩm, so sánh xe theo nhu cầu/ngân sách và giải đáp chính sách bảo hành, đổi trả, giao hàng.'
const stamp=()=>new Intl.DateTimeFormat('vi-VN',{hour:'2-digit',minute:'2-digit'}).format(new Date())
const greetingMessage=()=>({id:'greeting',role:'assistant',text:greeting,time:stamp()})
const SOURCE_LABELS={product:'Sản phẩm',faq:'FAQ',policy:'Chính sách',manual:'Bài viết'}

function SourceList({sources}){
  const seen=new Set(),items=[]
  for(const source of sources||[]){const key=source.document_id??source.title;if(!key||seen.has(key))continue;seen.add(key);items.push(source);if(items.length===3)break}
  if(!items.length)return null
  return <div className="mt-2 border-t pt-2"><p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Nguồn tham khảo</p><div className="mt-1 flex flex-wrap gap-1.5">{items.map((source)=>{const label=SOURCE_LABELS[source.source_type]||'Tài liệu',title=source.title||'Tài liệu MBike';return <span key={`${source.document_id}-${source.title}`} className="max-w-full truncate rounded-full border bg-slate-50 px-2 py-0.5 text-[11px]">{label}: {source.source_type==='product'&&source.slug?<Link to={`/products/${source.slug}`} className="underline decoration-dotted underline-offset-2 hover:text-primary">{title}</Link>:title}</span>})}</div></div>
}

export default function ChatbotWidget(){
  const [open,setOpen]=useState(false),[draft,setDraft]=useState(''),[thinking,setThinking]=useState(false),[messages,setMessages]=useState(()=>[greetingMessage()])
  const listRef=useRef(null),conversationRef=useRef(0),user=useAuthStore((state)=>state.user),role=useAuthStore((state)=>state.role)
  useEffect(()=>{listRef.current?.scrollTo({top:listRef.current.scrollHeight,behavior:'smooth'})},[messages,thinking,open])
  useEffect(()=>{
    let active=true
    chatbotService.getHistory().then(({messages:history})=>{
      if(!active||!history.length)return
      setMessages((current)=>current.length>1||conversationRef.current!==0?current:[greetingMessage(),...history])
    }).catch(()=>{})
    return ()=>{active=false}
  },[])
  if(['admin','manager','staff'].includes(role))return null
  const requestReply=async(text,userMessageId)=>{
    const conversation=conversationRef.current
    setThinking(true)
    try{
      const {reply}=await chatbotService.sendMessage({message:text})
      if(conversation!==conversationRef.current)return
      if(!reply)return
      setMessages((current)=>[...current,{id:reply.id?`srv-${reply.id}`:crypto.randomUUID(),role:'assistant',text:reply.text,sources:reply.sources,unanswered:reply.unanswered,time:reply.time||stamp()}])
    }catch(error){
      if(conversation!==conversationRef.current)return
      setMessages((current)=>current.map((item)=>item.id===userMessageId?{...item,failed:true,error:error.message}:item))
    }finally{
      if(conversation===conversationRef.current)setThinking(false)
    }
  }
  const send=async(value=draft)=>{const text=value.trim();if(!text||thinking)return;const id=crypto.randomUUID();setMessages((current)=>[...current,{id,role:'user',text,time:stamp()}]);setDraft('');await requestReply(text,id)}
  const retry=(message)=>{setMessages((current)=>current.filter((item)=>item.id!==message.id));void requestReply(message.text,message.id)}
  const newConversation=()=>{conversationRef.current+=1;chatbotService.resetSession();setThinking(false);setMessages([greetingMessage()]);setDraft('')}
  return <>
    {open&&<section aria-label="Trò chuyện với trợ lý MBike" className="fixed bottom-24 right-3 z-[70] flex h-[min(620px,calc(100dvh-8rem))] w-[min(390px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border bg-white shadow-2xl sm:bottom-24 sm:right-6">
      <header className="flex items-center justify-between bg-[#102d24] px-4 py-3 text-white"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-full bg-lime-300 text-[#102d24]"><Bot className="size-5"/></span><div><p className="flex items-center gap-1.5 text-sm font-semibold">MBike AI Assistant <Sparkles className="size-3 text-lime-300"/></p><p className="mt-0.5 flex items-center gap-1.5 text-xs text-white/70"><span className="size-1.5 rounded-full bg-lime-300"/>Đang hoạt động</p></div></div><div className="flex items-center gap-1"><button type="button" onClick={newConversation} aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới" className="rounded-lg p-2 hover:bg-white/10"><Plus className="size-4"/></button><button type="button" onClick={()=>setOpen(false)} aria-label="Đóng chat" className="rounded-lg p-2 hover:bg-white/10"><X className="size-4"/></button></div></header>
      <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto bg-[#f6f9f7] p-4" aria-live="polite">{messages.map((message)=><div key={message.id} className={'flex '+(message.role==='user'?'justify-end':'justify-start')}><div className={'max-w-[88%] rounded-2xl px-3.5 py-2.5 '+(message.role==='user'?'rounded-br-sm bg-primary text-white':'rounded-bl-sm border bg-white text-foreground')}><p className="whitespace-pre-line text-sm leading-5">{message.text}</p>{message.role==='assistant'&&<SourceList sources={message.sources}/>}<p className={'mt-1 text-right text-[10px] '+(message.role==='user'?'text-white/65':'text-muted-foreground')}>{message.time}</p>{message.failed&&<div className="mt-2 flex items-center justify-between gap-3 text-xs text-destructive"><span>{message.error||'Gửi thất bại.'}</span><button onClick={()=>retry(message)} className="inline-flex shrink-0 items-center gap-1 font-semibold"><RotateCw className="size-3"/>Thử lại</button></div>}</div></div>)}{thinking&&<div className="flex items-center gap-2 text-xs text-muted-foreground"><span className="flex gap-1"><i className="size-1.5 animate-bounce rounded-full bg-primary"/><i className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:120ms]"/><i className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:240ms]"/></span>MBike đang soạn câu trả lời…</div>}</div>
      <p className="border-t bg-white px-4 pt-2 text-[11px] text-muted-foreground">{user?'Câu trả lời được tổng hợp từ dữ liệu sản phẩm và chính sách của MBike.':'Trợ lý trả lời dựa trên dữ liệu sản phẩm và chính sách của MBike.'}</p>
      <form onSubmit={(event)=>{event.preventDefault();void send()}} className="flex items-end gap-2 bg-white p-3 pt-2"><textarea value={draft} onChange={(event)=>setDraft(event.target.value)} onKeyDown={(event)=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();void send()}}} rows={1} aria-label="Nhập tin nhắn" placeholder="Nhập câu hỏi… (Shift + Enter xuống dòng)" className="max-h-28 min-h-11 flex-1 resize-y rounded-xl border px-3 py-2.5 text-sm outline-none focus:border-primary"/><button disabled={!draft.trim()||thinking} aria-label="Gửi tin nhắn" className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-white transition hover:bg-primary/90 disabled:opacity-45"><Send className="size-4"/></button></form>
    </section>}
    <button type="button" onClick={()=>setOpen((value)=>!value)} aria-label={open?'Đóng chatbot':'Mở chatbot MBike'} aria-expanded={open} className="fixed bottom-4 right-3 z-[70] grid size-14 place-items-center rounded-full bg-primary text-white shadow-lg transition hover:scale-105 hover:bg-primary/90 sm:bottom-6 sm:right-6">{open?<X className="size-6"/>:<><MessageCircle className="size-6"/><span className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-white bg-lime-300"/></>}</button>
  </>
}
