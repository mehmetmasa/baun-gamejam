// The URL selects a workspace, never an identity. The server authorizes every request.
export const session={event:null,events:[],user:null,config:{},unread:0,demo:false};
const selected=()=>new URLSearchParams(location.search).get('event') || session.event?.id;
const headers=()=>({'X-Requested-With':'JamAdasi',...(selected()?{'X-Event':selected()}:{})});
function apiError(status,body) {
  return Object.assign(new Error(body?.message||body?.error||'İstek tamamlanamadı. Bağlantını kontrol et.'),{status,body});
}
export async function api(path,data) {
  const post=data!==undefined;
  const response=await fetch('/api'+path,{
    method:post?'POST':'GET',credentials:'same-origin',cache:'no-store',
    headers:{...headers(),...(post?{'Content-Type':'application/json'}:{})},
    body:post?JSON.stringify(data):undefined
  });
  const result=await response.json().catch(()=>null);
  if(!response.ok) throw apiError(response.status,result);
  return result;
}
export function switchEvent(id,path='') {
  location.assign('?event='+encodeURIComponent(id)+'#/'+path.replace(/^#?\//,''));
}
export function download(id,eventId=selected()) {
  return '/api/files/'+encodeURIComponent(id)+'?event='+encodeURIComponent(eventId);
}
export function upload(file,kind,progress) {
  return new Promise((resolve,reject)=>{
    const data=new FormData(), xhr=new XMLHttpRequest();
    data.append('file',file);
    xhr.open('POST','/api/files?kind='+encodeURIComponent(kind));
    for(const [k,v] of Object.entries(headers())) xhr.setRequestHeader(k,v);
    xhr.responseType='json';
    xhr.upload.onprogress=e=>{if(e.lengthComputable)progress?.(Math.round(100*e.loaded/e.total))};
    xhr.onerror=xhr.onabort=()=>reject(apiError(0));
    xhr.onload=()=>xhr.status===201 && xhr.response?.id?resolve(xhr.response.id):reject(apiError(xhr.status,xhr.response));
    xhr.send(data);
  });
}
