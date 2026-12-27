import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(TEST_DIR);
const ASAR_PATH = process.env.DSH_APP_ASAR ?? 'D:/Harness_Desktop/resources/app.asar';
const DEPS = path.resolve(ROOT, '.work/browser-deps/node_modules');
const RUNTIME_DEPS = path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const MAX_ASAR_ENTRY_BYTES = 64 * 1024 * 1024;
const MAX_ASAR_HEADER_BYTES = 32 * 1024 * 1024;

function readExactly(fd, buffer, position, label) {
  let done = 0;
  while (done < buffer.length) {
    const count = fs.readSync(fd, buffer, done, buffer.length - done, position + done);
    if (count === 0) throw new Error(`Truncated ASAR ${label}`);
    done += count;
  }
}

function asarIndex(asarPath) {
  const fd = fs.openSync(asarPath, 'r');
  try {
    const archiveSize = fs.fstatSync(fd).size;
    if (!Number.isSafeInteger(archiveSize) || archiveSize < 16) throw new Error('Truncated ASAR prelude');
    const prelude = Buffer.alloc(16);
    readExactly(fd, prelude, 0, 'prelude');
    const headerSize = prelude.readUInt32LE(4);
    const jsonLength = prelude.readUInt32LE(12);
    if (jsonLength <= 0 || jsonLength > MAX_ASAR_HEADER_BYTES || headerSize < 8 || jsonLength > headerSize - 8) throw new Error('Unexpected ASAR header size');
    const headerDataStart = 8 + headerSize; // Pickle framing includes padding after the JSON.
    if (headerDataStart > archiveSize) throw new Error('Truncated ASAR header');
    const header = Buffer.alloc(jsonLength);
    readExactly(fd, header, 16, 'header');
    return { fd, archiveSize, headerDataStart, files: JSON.parse(header.toString('utf8')) };
  } catch (error) {
    fs.closeSync(fd);
    throw error;
  }
}

function entryAt(files, entryPath) {
  return entryPath.split('/').reduce((node, key) => node?.files?.[key], files);
}

export function readAsarEntry(entryPath, asarPath = ASAR_PATH) {
  const index = asarIndex(asarPath);
  try {
    const entry = entryAt(index.files, entryPath);
    if (!entry || entry.files || entry.unpacked) throw new Error(`ASAR entry unavailable: ${entryPath}`);
    if (!Number.isSafeInteger(entry.size) || entry.size < 0 || entry.size > MAX_ASAR_ENTRY_BYTES) throw new Error(`Invalid ASAR entry size: ${entryPath}`);
    // Standard ASAR offsets are decimal strings. Safe numeric offsets remain supported.
    const offset = typeof entry.offset === 'string' && /^\d+$/.test(entry.offset) ? Number(entry.offset) : entry.offset;
    if (!Number.isSafeInteger(offset) || offset < 0) throw new Error(`Invalid ASAR entry offset: ${entryPath}`);
    if (offset > index.archiveSize - index.headerDataStart) throw new Error(`ASAR entry outside archive: ${entryPath}`);
    const position = index.headerDataStart + offset;
    if (entry.size > index.archiveSize - position) throw new Error(`Truncated ASAR entry: ${entryPath}`);
    const data = Buffer.alloc(entry.size);
    readExactly(index.fd, data, position, 'entry');
    return data;
  } finally {
    fs.closeSync(index.fd);
  }
}

export function readOfficialFile(name, file = 'lib/client.js') {
  return process.env.DSH_NEXT_ROOT
    ? fs.readFileSync(path.join(process.env.DSH_NEXT_ROOT, name, file), 'utf8')
    : readAsarEntry(`dsh/node_modules/@deepseek-ai/dsh-${name}/${file}`).toString('utf8');
}

// Read CSS Modules exports instead of baking a build-specific hash into the fixture.
export function readOfficialModelClasses(source = readOfficialFile('client-ui-model-selection')) {
  const literal = source.match(/var ModelSelect_module_css_default\s*=\s*(\{[\s\S]*?\});/);
  if (!literal) throw new Error('Could not locate official ModelSelect class exports');
  const classes = JSON.parse(literal[1].replace(/:\x60([A-Za-z0-9_-]+)\x60/g, ':"$1"'));
  for (const key of ['root', 'menu', 'groups', 'cell', 'cellValue', 'option', 'modelOption', 'optionCopy', 'modelName', 'check']) {
    if (typeof classes[key] !== 'string' || !/^[A-Za-z0-9_-]+$/.test(classes[key])) throw new Error(`Invalid official ModelSelect class: ${key}`);
  }
  return classes;
}

export function readOfficialCss(source = readOfficialFile('client-ui-model-selection')) {
  const literal = source.match(/const css = ("(?:\\.|[^"\\])*");/);
  const stylesheet = source.match(/text:context=>`([\s\S]*?)`\}\}\}\)\}\)/);
  if (!literal && !stylesheet) throw new Error('Could not locate official ModelSelect CSS in the installed package');
  const css = literal ? JSON.parse(literal[1]) : stylesheet[1];
  return css + '\n@supports(corner-shape:superellipse(1.5)){:root{--dsw-corner-shape:superellipse(1.5)}*,:before,:after{corner-shape:var(--dsw-corner-shape)}}';
}

export function resolveBrowser() {
  if (process.env.BROWSER_EXECUTABLE && fs.existsSync(process.env.BROWSER_EXECUTABLE)) return process.env.BROWSER_EXECUTABLE;
  if (fs.existsSync(CHROME)) return CHROME;
  if (fs.existsSync(EDGE)) return EDGE;
  throw new Error('Set BROWSER_EXECUTABLE to an installed Chromium based browser');
}

export function resolveDependency(name, file) {
  for (const base of [path.join(ROOT, 'node_modules'), DEPS, RUNTIME_DEPS]) {
    const candidate = path.join(base, name, file);
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`Missing browser test dependency: ${name}/${file}`);
}

export async function startBrowserFixture() {
  const react = fs.readFileSync(resolveDependency('react', 'umd/react.development.js'));
  const reactDom = fs.readFileSync(resolveDependency('react-dom', 'umd/react-dom.development.js'));
  const plugin = fs.readFileSync(path.join(ROOT, 'lib/client.js'));
  const source = readOfficialFile('client-ui-model-selection');
  const classes = readOfficialModelClasses(source);
  // Caption was renamed when support for agent teams landed.
  classes.triggerCaption ??= classes.triggerEffort;
  // The test component calculates its own position. Reset only native anchor positioning.
  const nativeCss = Buffer.from(readOfficialCss(source) + '\n.' + classes.menu +
    '{position-anchor:auto;position-area:none;inset:auto;margin:0;place-self:start;position-try-fallbacks:none}');
  const supportsModelSearch = Boolean(classes.search && classes.searchRow) && /role:\s*["'`]searchbox["'`]/.test(source);
  const nativeFixtureUi = fixtureUi.replace(/wq12jW_([A-Za-z]+)/g, (_, key) => {
    // Optional search exports are absent on earlier RC builds. Basic fixtures must still start.
    if (!classes[key] && ['empty', 'search', 'searchRow', 'triggerCaption', 'triggerLabel', 'trigger'].includes(key)) return `fixture-${key}`;
    if (typeof classes[key] !== 'string' || !/^[A-Za-z0-9_-]+$/.test(classes[key])) throw new Error(`Invalid official ModelSelect class: ${key}`);
    return classes[key];
  });
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/preview') {
      const html = fs.readFileSync(path.join(ROOT, 'preview/panel.html'), 'utf8');
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html.replace('<!-- bundle -->', '<link rel="stylesheet" href="/native.css"><script src="/react.js"></script><script src="/react-dom.js"></script><script src="/fixture-ui.js"></script><script src="/plugin.js"></script>'));
      return;
    }
    if (url.pathname === '/' || url.pathname === '/fixture') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/native.css"><style>html,body{box-sizing:border-box;margin:0;min-height:100%;font:16px Arial,sans-serif}*,*:before,*:after{box-sizing:inherit}body{padding:clamp(16px,4vw,36px);padding-top:clamp(190px,42vh,350px);background:#f4f5f7;color:#202124}body[data-theme=dark]{background:#17181b;color:#eee}.fixture{box-sizing:border-box;width:min(420px,calc(100vw - 48px));padding:24px;background:#fff;border-radius:18px}body[data-theme=dark] .fixture{background:#242529}.label{margin-bottom:12px}</style></head><body><div class="fixture"><div class="label">Model selection fixture</div><div id="app"></div></div><script src="/react.js"></script><script src="/react-dom.js"></script><script src="/fixture-ui.js"></script><script src="/plugin.js"></script><script>window.__fixtureReady=true</script></body></html>`);
      return;
    }
    const payloads = { '/react.js': react, '/react-dom.js': reactDom, '/fixture-ui.js': Buffer.from(`window.__fixtureSupportsSearch=${JSON.stringify(supportsModelSearch)};\n` + nativeFixtureUi), '/plugin.js': plugin, '/native.css': nativeCss };
    const body = payloads[url.pathname];
    if (!body) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': url.pathname === '/native.css' ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8' });
    res.end(body);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return { server, url: `http://127.0.0.1:${server.address().port}/`, executablePath: resolveBrowser(), supportsModelSearch };
}

export const fixtureUi = String.raw`
  const React = window.React;
  const ReactDOM = window.ReactDOM;
  const h = React.createElement;
  const levels=[{id:'off',name:'Off'},{id:'low',name:'Low'},{id:'high',name:'High'},{id:'max',name:'Max'}];
  const sessions=new Map(),bindings=new Map();
  const demo=document.body.hasAttribute('data-preview');
  const goalMode=demo||new URL(location.href).searchParams.get('goal')==='1';
  const allModelIds=new URL(location.href).searchParams.has('manyModels')?['deepseek-chat','deepseek-reasoner','fixture-model-3','fixture-model-4','fixture-model-5']:['deepseek-chat','deepseek-reasoner'];
  function getSession(id){
    if(sessions.has(id))return sessions.get(id);
    const session={
      id,opens:0,messages:0,selections:[],current:{provider:'deepseek',model:'deepseek-chat'},effort:'high',pending:null,generation:0,pane:'root',reports:[],directoryLookups:[]
    };
    const listeners=new Set();
    const makeSnapshot=()=>({
      current:{...session.current,reasoningEffort:session.effort},value:{...session.current,reasoningEffort:session.effort},
      status:session.pending?'selecting':'ready',pending:session.pending&&{...session.pending},error:null,
      groups:[{id:'deepseek',name:'DeepSeek',models:allModelIds.map(id=>({id,name:id,reasoning:{efforts:levels,defaultEffort:id==='deepseek-reasoner'?'max':'high'}}))}]
    });
    let cachedSnapshot=makeSnapshot();
    const publish=()=>{
      cachedSnapshot=makeSnapshot();
      session.reports.push({effort:session.effort,pending:session.pending&&{...session.pending}});
      for(const fn of listeners)fn();
    };
    session.report=(effort)=>{session.effort=effort;publish();};
    if(goalMode){
      const goal={name:'goal',token:'/goal '},subscribers=new Set();
      let snapshot={draftRev:0,claim:null,attachmentIds:[],occurrences:[]},commandRev;
      session.setDraft=(draft,claim=snapshot.claim)=>{
        session.draft=draft;
        session.phase=claim?'claimed':'plain';
        snapshot={...snapshot,draft,claim,phase:session.phase,draftRev:snapshot.draftRev+1};
        for(const fn of subscribers)fn();
      };
      session.setDraft('');
      session.commandAttempts=0;
      const input={
        state:{getSnapshot:()=>snapshot,subscribe(fn){subscribers.add(fn);return()=>subscribers.delete(fn);}},
        canInsertReferences:()=>true,
        beginCommand(claim,span){
          session.commandAttempts++;
          if(claim!==goal||span.draftRev!==snapshot.draftRev||span.start!==0||span.end!==0||snapshot.draft)return false;
          session.setDraft('/goal',claim);
          commandRev=snapshot.draftRev;
          return true;
        }
      };
      const triggers={async resolveClaim(token,signal){
        await session.claimGate?.promise;
        if(!signal.aborted&&token==='/goal')return goal;
      }};
      const services={
        conversation:{input:{for:ctx=>ctx===scope?input:undefined}},
        inputTriggers:{sessionOf:ctx=>ctx===scope?triggers:undefined}
      };
      const scope={
        get:name=>services[name],
        bail(ctx,reason,{guard}){
          if(ctx!==scope||reason!=='slash/input-consume-token'||guard.kind!=='bare-token'||guard.token!=='/goal'
            ||snapshot.draft!=='/goal'||snapshot.claim!==goal||commandRev!==snapshot.draftRev)return false;
          session.setDraft('',null);
          return true;
        }
      };
      const inactive={getSnapshot:()=>null,subscribe:()=>()=>{}};
      session.projections={faceOf:name=>name==='goal'||name==='plan'?inactive:undefined};
      session.getSnapshot=()=>({id,running:false,removed:false});
      bindings.set(id,{ctx:scope,session});
    }
    session.directory={
      store:{
        getSnapshot:()=>cachedSnapshot,
        subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);}
      },
      load(){},
      async select(selection){
        session.selections.push({...selection});
        const generation=++session.generation;
        session.pending={...selection};
        publish();
        await (session.selectionGate?.promise??new Promise(resolve=>setTimeout(resolve,90)));
        if(generation!==session.generation)return;
        session.current={provider:selection.provider,model:selection.model};
        session.effort=selection.reasoningEffort??(selection.model==='deepseek-reasoner'?'max':'high');
        session.pending=null;
        publish();
        return cachedSnapshot.value;
      }
    };
    sessions.set(id,session);
    return session;
  }
  const primarySessionId=new URL(location.href).searchParams.get('session')||'session-1';
  const state=window.__fixture=getSession(primarySessionId);
  window.__fixtureSessions=sessions;
  const modelName=(id)=>id==='deepseek-chat'?'DeepSeek-V4.1-Flash':id==='deepseek-reasoner'?'DeepSeek-R1':id;
  function OfficialModelSelect({sessionId}){
    const state=getSession(sessionId);
    const directory=state.directory;
    const selected=React.useSyncExternalStore(directory.store.subscribe,directory.store.getSnapshot).current;
    const id='official-model-'+sessionId,menuId=id+'-menu';
    const [open,setOpen]=React.useState(false),[pane,setPane]=React.useState('root');
    const [query,setQuery]=React.useState('');
    const showSearch=window.__fixtureSupportsSearch&&allModelIds.length>4;
    const visibleModels=allModelIds.filter(model=>modelName(model).toLowerCase().includes(query.toLowerCase()));
    const choose=(model)=>{directory.select({provider:'deepseek',model});setOpen(false);setPane('root');setQuery('');};
    const [menuPos,setMenuPos]=React.useState(null), triggerRef=React.useRef(null), menuRef=React.useRef(null);
    state.pane=pane;
    React.useLayoutEffect(()=>{
      if(!open)return;
      const place=()=>{
        const el=menuRef.current,trigger=triggerRef.current;
        if(!el||!trigger)return;
        const rect=trigger.getBoundingClientRect(),margin=12,gap=8;
        const left=Math.min(Math.max(margin,demo?rect.right-el.offsetWidth:rect.left),Math.max(margin,window.innerWidth-el.offsetWidth-margin));
        const edge=rect.top-gap;
        setMenuPos(edge-el.offsetHeight>=margin
          ? {position:'fixed',left,bottom:window.innerHeight-edge}
          : {position:'fixed',left,top:Math.max(margin,Math.min(rect.bottom+gap,window.innerHeight-el.offsetHeight-margin))});
      };
      place();
      const observer=typeof ResizeObserver==='function'&&menuRef.current?new ResizeObserver(place):null;
      if(observer&&menuRef.current)observer.observe(menuRef.current);
      window.addEventListener('resize',place);
      return()=>{observer&&observer.disconnect();window.removeEventListener('resize',place);};
    },[open,pane]);
    const menu=open ? h('div',{ref:menuRef,id:menuId,className:'wq12jW_menu',role:pane==='model'?'group':'menu','aria-label':'Select model',style:menuPos??{position:'fixed',left:12,top:12}},pane==='root' ? [
      h('button',{key:'models',type:'button',role:'menuitem',className:'wq12jW_cell',onClick:()=>setPane('model')},h('span',{className:'wq12jW_cellLabel'},'模型'),h('span',{className:'wq12jW_cellValue'},modelName(state.current.model)),h('svg',{className:'wq12jW_cellChevron',width:12,height:12},h('path',{d:'M4 2l4 4-4 4',fill:'none',stroke:'currentColor'}))),
      h('button',{key:'effort',type:'button',role:'menuitem',className:'wq12jW_cell',onClick:()=>{}},h('span',{className:'wq12jW_cellLabel'},'推理等级'),h('span',{className:'wq12jW_cellValue'},state.effort),h('svg',{className:'wq12jW_cellChevron',width:12,height:12},h('path',{d:'M4 2l4 4-4 4',fill:'none',stroke:'currentColor'})))
    ] : [
      showSearch&&h('div',{key:'search',className:'wq12jW_searchRow'},h('input',{className:'wq12jW_search',type:'text',role:'searchbox','aria-label':'Search models','aria-controls':id+'-models',placeholder:'Search models',value:query,readOnly:state.pending!==null,onChange:event=>setQuery(event.target.value),onKeyDown:event=>{if(event.key==='ArrowDown'){event.preventDefault();menuRef.current?.querySelector('[role="menuitemradio"]:not(:disabled)')?.focus();}}})),
      h('div',{key:'models',id:id+'-models',hidden:visibleModels.length===0,className:'wq12jW_groups scrollable',role:'menu','aria-label':'Models'},
        h('div',{className:'fixture-model-group'}, h('div',{role:'heading',className:'fixture-groupLabel'},'DeepSeek'), ...visibleModels.map((model)=>
          h('button',{key:model,type:'button',role:'menuitemradio',className:'wq12jW_option wq12jW_modelOption','aria-checked':String(state.current.model===model),disabled:state.pending!==null,onClick:()=>choose(model),onKeyDown:event=>{if(event.key==='Enter'){event.preventDefault();choose(model);}}},
            h('span',{className:'wq12jW_optionCopy'},h('span',{className:'wq12jW_modelName','data-provider-id':'deepseek','data-model-id':model},modelName(model))),
            h('span',{className:'wq12jW_check'},state.current.model===model?h('svg',{viewBox:'0 0 24 24',width:20,height:20,'aria-hidden':true},h('path',{d:'m5 12 4 4L19 6',fill:'none',stroke:'currentColor',strokeWidth:1.8})):null)))))
      ,visibleModels.length===0&&h('div',{key:'empty',className:'wq12jW_empty',role:'status'},'No matching models')
    ]) : null;
    return h('div',{className:'wq12jW_root',onKeyDown:(event)=>{if(event.key==='Escape'&&open){event.preventDefault();if(pane!=='root')setPane('root');else setOpen(false);triggerRef.current?.focus();}}},h('button',{ref:triggerRef,type:'button',className:'wq12jW_trigger','aria-label':'Select model','aria-haspopup':'menu','aria-expanded':String(open),'aria-controls':open?menuId:undefined,onClick:()=>{state.opens++;setOpen(!open);setPane('root');setQuery('')}},h('span',{className:'wq12jW_triggerLabel'},modelName(selected.model)),h('span',{className:'wq12jW_triggerCaption'},levels.find(item=>item.id===selected.reasoningEffort)?.name)),menu && ReactDOM.createPortal(menu,document.body));
  }
  function App({sessionId}){return h('div',{'data-composer-card':'','data-fixture-session':sessionId},h(OfficialModelSelect,{sessionId}),h('div',{className:'slot-mount'},window.__slotComponent?h(window.__slotComponent,{sessionId}):null));}
  window.__fixtureRender=(sessionId=primarySessionId)=>ReactDOM.render(h(App,{sessionId}),document.getElementById('app'));
  window.__mountSecondSession=()=>{if(document.getElementById('app-session-2'))return;const root=document.createElement('div');root.id='app-session-2';document.body.appendChild(root);ReactDOM.render(h(App,{sessionId:'session-2'}),root);};
  window.__ModuleLoader__={load(registration){window.__registration=registration;}};
  window.__fixtureRender();
  const ctx={
    slots:{
      inject(_name,setup){setup();},
      register(entry,SlotComponent){window.__slotComponent=SlotComponent;setTimeout(()=>window.__fixtureRender(),0);return()=>{};}
    },
    modelDirectories:{directoryFor(sessionId){const session=getSession(sessionId);session.directoryLookups.push(sessionId);return sessionId.startsWith('session-')?session.directory:null;}},
    sessions:{binding:id=>bindings.get(id)},
    remote:{},console
  };
  window.__loadPlugin=()=>{window.__plugin=window.__registration.factory((name)=>name==='react'?React:name==='react-dom'?ReactDOM:(()=>{throw Error('Unexpected require '+name)})());return window.__plugin;};
  window.__applyPlugin=()=>window.__loadPlugin().apply(ctx);
  window.__directory=state.directory;
`;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const fixture = await startBrowserFixture();
  console.log(`Plugin preview: ${fixture.url}preview`);
  console.log('Press Ctrl+C to stop the local fixture server.');
  const shutdown = () => fixture.server.close(() => process.exit(0));
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}
