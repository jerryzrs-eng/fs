"""Switch between two real GtkStack children. No lifecycle events are dispatched by the test."""
import ctypes as C, json, os, threading, time, sys
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from hashlib import sha256
if len(sys.argv) != 3:
    raise SystemExit('usage: gtk-view.py EXTRACTED_PRODUCTION DA_96_SAVE')
root=Path(sys.argv[1]).resolve()
data=Path(sys.argv[2]).read_bytes()
assert sha256(data).hexdigest() == '794c290984bc7bc367204559930c3dc9cbda46c706c90114045258525a3fc997'

records={}
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs): super().__init__(*args, directory=str(root),**kwargs)
    def log_message(self,*args):pass
    def do_GET(self):
        if self.path=='/fixture.json':
            self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(data)
        else: return super().do_GET()
    def do_POST(self):
        key=self.path.rsplit('/',1)[-1]
        records[key]=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        print(json.dumps({'step':key,'value':records[key]},ensure_ascii=False),flush=True)
        self.send_response(204);self.end_headers()
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
ptr=C.c_void_p;string=C.c_char_p;i=C.c_int;gtk=C.CDLL('libgtk-4.so.1');wk=C.CDLL('libwebkitgtk-6.0.so.4');glib=C.CDLL('libglib-2.0.so.0')
def call(lib,name,restype,types,*args):
    f=getattr(lib,name);f.argtypes=types;f.restype=restype;return f(*args)
call(gtk,'gtk_init',None,[])
window=call(gtk,'gtk_window_new',ptr,[]); stack=call(gtk,'gtk_stack_new',ptr,[])
game=call(wk,'webkit_web_view_new',ptr,[]);other=call(gtk,'gtk_label_new',ptr,[string],b'Other tab')
for widget,title in [(game,b'game'),(other,b'reader')]:
    call(gtk,'gtk_stack_add_named',ptr,[ptr,ptr,string],stack,widget,title)
call(gtk,'gtk_window_set_child',None,[ptr,ptr],window,stack)
call(gtk,'gtk_window_set_default_size',None,[ptr,i,i],window,956,440)
call(gtk,'gtk_window_present',None,[ptr],window)
def switch(widget):call(gtk,'gtk_stack_set_visible_child',None,[ptr,ptr],stack,widget)
def js(code):call(wk,'webkit_web_view_evaluate_javascript',None,[ptr,string,C.c_ssize_t,string,string,ptr,ptr,ptr],game,code.encode(),-1,None,None,None,None,None)
setup="""
const start=performance.now();Date.now=()=>1800000000000+Math.floor(performance.now()-start)
window.transitions=[]
for(const t of ['pointerup','click','keydown']) document.addEventListener(t,e=>transitions.push({event:t,trusted:e.isTrusted,visible:document.visibilityState,activation:navigator.userActivation?.isActive}),true)
for(const method of ['resume','close']) {const original=AudioContext.prototype[method]; AudioContext.prototype[method]=function(...args){transitions.push({call:method,state:this.state}); const result=original.apply(this,args);result.then(()=>transitions.push({done:method,state:this.state})).catch(e=>transitions.push({error:String(e)}));return result}}
document.addEventListener('visibilitychange',e=>transitions.push({visibility:document.visibilityState,trusted:e.isTrusted,t:performance.now()}))
window.report=(key,data)=>fetch('/audit/'+key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
window.sample=()=>({events:transitions,clock:__clockDiagnostics(),scene:__presentationDiagnostics().resources.scene.suspended,audio:__presentationDiagnostics().resources.audio.state,people:__shelterSnapshot().residents.length,canvas:document.querySelector('#world canvas').width})
window.addEventListener('load',async()=>{try{
  const wait=async f=>{for(let j=0;j<250;j++){if(f())return;await new Promise(r=>setTimeout(r,100))}throw Error('UI readiness '+f)}
  await wait(()=>window.__clockDiagnostics&&document.querySelector('#world')?.dataset.ready==='true')
  document.querySelector('[data-view=settings]').click()
  const file=await (await fetch('/fixture.json')).blob()
  const dt=new DataTransfer();dt.items.add(new File([file],'96.json',{type:'application/json'}));const input=document.querySelector('[data-import]');input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}))
  await wait(()=>document.querySelector('[data-action=confirm-import]'))
  document.querySelector('[data-action=confirm-import]').click()
  await wait(()=>__shelterSnapshot().residents.length===96)
  await report('ready',sample())
}catch(e){await report('error',String(e))}})
"""
mgr=call(wk,'webkit_web_view_get_user_content_manager',ptr,[ptr],game)
scr=call(wk,'webkit_user_script_new',ptr,[string,i,i,ptr,ptr],setup.encode(),0,0,None,None)
call(wk,'webkit_user_content_manager_add_script',None,[ptr,ptr],mgr,scr)
call(wk,'webkit_user_script_unref',None,[ptr],scr)
call(wk,'webkit_web_view_load_uri',None,[ptr,string],game,('http://127.0.0.1:%d/?qa=1&presentation=v2'%server.server_port).encode())
def spin(seconds,pred=None):
    end=time.monotonic()+seconds
    while time.monotonic()<end:
        for k in range(40):
            if not call(glib,'g_main_context_iteration',i,[ptr,i],None,0):break
        if pred and pred():return
        time.sleep(.007)
    if pred:raise TimeoutError('browser receipt')
def sample(name):
    js("report('%s',sample())"%name);spin(7,lambda:name in records)
spin(35,lambda:'ready'in records or 'error'in records)
assert 'error' not in records, records
# An actual X11 pointer click unlocks the audio device without script dispatch.
x11=C.CDLL('libX11.so.6');xt=C.CDLL('libXtst.so.6')
disp=call(x11,'XOpenDisplay',ptr,[ptr],None)
call(xt,'XTestFakeMotionEvent',i,[ptr,i,i,i,C.c_ulong],disp,-1,350,170,0)
call(gtk,'gtk_widget_grab_focus',i,[ptr],game)
call(xt,'XTestFakeMotionEvent',i,[ptr,i,i,i,C.c_ulong],disp,-1,380,172,0)
for state in [1,0]:call(xt,'XTestFakeButtonEvent',i,[ptr,C.c_uint,i,C.c_ulong],disp,1,state,0)
call(x11,'XSync',i,[ptr,i],disp,0);spin(1)
sample('foreground');switch(other);spin(1.6);sample('background');switch(game);spin(1.6);sample('returned')
assert records['background']['clock']['suspended'] and records['background']['scene'] and any(e.get('trusted') and e.get('visibility')=='hidden' for e in records['background']['events'])
assert not records['returned']['clock']['suspended'] and records['returned']['people']==96 and any(e.get('trusted') and e.get('visibility')=='visible' for e in records['returned']['events'])
call(gtk,'gtk_widget_grab_focus',i,[ptr],game)
call(xt,'XTestFakeMotionEvent',i,[ptr,i,i,i,C.c_ulong],disp,-1,380,172,0)
for state in [1,0]:call(xt,'XTestFakeButtonEvent',i,[ptr,C.c_uint,i,C.c_ulong],disp,1,state,0)
call(x11,'XSync',i,[ptr,i],disp,0);spin(2);sample('next-gesture')
if records['next-gesture']['audio']!='running':
    for state in [1,0]:call(xt,'XTestFakeKeyEvent',i,[ptr,C.c_uint,i,C.c_ulong],disp,40,state,0)
    call(x11,'XSync',i,[ptr,i],disp,0);spin(2);sample('next-key')
    assert records['next-key']['audio']=='running'
