"""Run against a throwaway application database. Requires Python 3.11+ and websockets >=15."""
import os,sys,json,urllib.request,urllib.error,http.cookiejar,secrets,uuid
from websockets.sync.client import connect
from websockets.exceptions import ConnectionClosed
base=os.getenv('SKETCHSYNC_URL','http://127.0.0.1:8080')
run=os.getenv('TEST_RUN',secrets.token_hex(4))
class Client:
    def __init__(self, prefix, login=False):
        self.jar=http.cookiejar.CookieJar()
        self.http=urllib.request.build_opener(urllib.request.ProxyHandler({}),urllib.request.HTTPCookieProcessor(self.jar))
        self.token=self.call('/session')['csrf']
        self.username=prefix+run
        self.user=self.call('/login' if login else '/signup',{'username':self.username,'name':prefix,'password':'test-only-'+run})
        self.token=self.call('/session')['csrf']
    def call(self,path,data=None,expect=200,method=None):
        req=urllib.request.Request(base+'/api'+path,data=json.dumps(data).encode() if data is not None else None,method=method,headers={'Content-Type':'application/json','X-CSRF-TOKEN':getattr(self,'token','')})
        try:resp=self.http.open(req,timeout=10)
        except urllib.error.HTTPError as err: resp=err
        raw=resp.read()
        assert resp.code==expect,(path,resp.code,raw[:500])
        return json.loads(raw) if raw else None
    def socket(self,id):
        cookie='; '.join(c.name+'='+c.value for c in self.jar)
        return connect(base.replace('http','ws',1)+'/live/'+id+'/'+str(uuid.uuid4()),origin=base,additional_headers={'Cookie':cookie},proxy=None,max_size=7000000)
def get(ws,kind):
    for _ in range(20):
        x=json.loads(ws.recv(timeout=5))
        if x['type']==kind:return x
        if x['type']=='rejected':raise AssertionError(x)
    raise AssertionError(kind)
def send(ws,op,rid=None,rev=0):
    rid=rid or str(uuid.uuid4())
    ws.send(json.dumps({'type':'op','requestId':rid,'base':rev,'payload':op}))
    return rid
if sys.argv[1:]==['restart']:
    a=Client('owner',True)
    b=a.call('/boards')[0]
    with a.socket(b['id']) as w:
        s=get(w,'state')['board']
        assert len(s['objects'])==2 and len(s['messages'])==1 and s['title']=='Persistent'
    print('PASS login and saved board, drawings and chat after server restart');sys.exit()
a=Client('owner'); b=Client('peer'); c=Client('third')
assert len({client.user['id'] for client in (a,b,c)}) == 3
assert Client('third',True).user['id'] == c.user['id']
print('PASS three independent signups and third account login')
board=a.call('/boards',{'title':'Integration check','background':'#ffffff','objects':[]})['id']
path='/boards/'+board
assert b.call('/boards')==[]
b.call(path+'/members',expect=403)
with b.socket(board) as w: get(w,'revoked')
link=a.call(path+'/links',{'role':'viewer'})
assert b.call('/redeem',link)['id']==board
b.call('/redeem',link,400)
b.call(path+'/links',{'role':'editor'},403)
print('PASS private access, single-use viewer invitation and role restrictions')
def rectangle(id):
    return {'type':'add','object':{'type':'rectangle','id':id,'x':0,'y':0,'w':145,'h':80,'color':'#222222','width':3,'opacity':1}}
with a.socket(board) as x,b.socket(board) as y:
    assert get(x,'state')['board']['permission']=='owner'
    assert get(y,'state')['board']['permission']=='viewer'
    x.send(json.dumps({'type':'hello','payload':{}}))
    hello=get(y,'hello')
    assert hello['payload']=={'name':'owner','viewer':False,'accountId':a.user['id']}
    y.send(json.dumps({'type':'here','target':hello['sender'],'payload':{'name':'forged','viewer':False,'accountId':a.user['id']}}))
    assert get(x,'here')['payload']=={'name':'peer','viewer':True,'accountId':b.user['id']}
    print('PASS live greetings and server-verified participant names and permissions')
    send(y,rectangle('bad'));get(y,'rejected')
    rid=send(x,rectangle('first'));get(x,'op')
    assert get(y,'op')['payload']['object']['id']=='first'
    send(x,rectangle('first'),rid);get(x,'ack')
    send(y,{'type':'chat','message':{'text':'Hello team','name':'forged'}})
    assert get(x,'op')['payload']['message']['name']=='peer'
    get(y,'op')
    y.send(json.dumps({'type':'voice:join','payload':{}}))
    get(x,'voice:join')
    a.call(path+'/members',{'username':b.username,'role':'editor'})
    get(y,'changed')
    print('PASS drawing, duplicate suppression, read-only enforcement, chat and voice signaling')
    with b.socket(board) as z:
        assert get(z,'state')['board']['permission']=='editor'
        send(z,rectangle('second'));get(z,'op');get(x,'op')
        send(x,{'type':'replace','objects':[]},rev=0);get(x,'rejected')
        a.call(path+'/versions',{})
        version=b.call(path+'/versions')[0]
        assert len(b.call(path+'/versions/'+version['id']))==2
        send(x,{'type':'meta','patch':{'title':'Persistent'}});get(x,'op');get(z,'op')
        a.call(path+'/members',{'username':b.username,'role':'remove'})
        get(z,'revoked')
        assert b.call('/boards')==[]
        print('PASS editor edits, stale replacement rejection, checkpoints and immediate revocation')
    a.call('/logout',{},204)
    try: get(x,'expired')
    except ConnectionClosed as closed: assert closed.rcvd.code==1008
print('PASS logout closes live socket')
