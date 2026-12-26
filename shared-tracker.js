import { snippet } from "./site.js";
export function trackerResponse(req, sites) {
  const origin = req.headers.get("Origin");
  const a = sites.find((s) => origin === "https://" + s.domain);
  const headers = {
    "Access-Control-Allow-Origin": origin || "null",
    Vary: "Origin",
    "Content-Type": "application/javascript; charset=utf-8",
    "Cache-Control": "private, max-age=300",
    "X-Content-Type-Options": "nosniff",
  };
  if (!a) return new Response("", { headers, status: 200 });
  const code = snippet(a.id, "").slice(8, -9);
  if (!code.includes("/rest/v1/rpc/portfolio_track"))
    return new Response("", { status: 503 });
  return new Response(
    `(()=>{
 if(location.origin!==${JSON.stringify(origin)}||navigator.globalPrivacyControl||navigator.doNotTrack==="1"||window.__lbPrompt)return;
 window.__lbPrompt=true;
 const key="lbConsent";
 let saved;
 try{saved=localStorage.getItem(key)}catch{return}
 function start(){const lbCountry=${JSON.stringify(/^[A-Z]{2}$/.test(req.cf?.country)?req.cf.country:"")};${code}}
 const box=document.createElement("div")
 document.body.append(box)
 const shadow=box.attachShadow({mode:"open"})
 shadow.innerHTML='<style>:host{display:block}aside{position:fixed;left:14px;bottom:14px;width:350px;max-width:calc(100vw - 28px);box-sizing:border-box;background:white;border:1px solid #dfe3ed;border-radius:15px;box-shadow:0 6px 32px #0b14332b;padding:16px;z-index:999999;color:#1d2436;font:14px/1.5 system-ui}p{margin:5px 0 13px;color:#46516a}button{cursor:pointer;font:500 13px system-ui;border:0;background:#f0f2f7;color:#242d46;border-radius:9px;padding:10px 18px}aside button{width:48%}button:last-child{float:right}.prefs{display:block;margin:5px auto 14px;font-size:12px;padding:6px 12px}</style><button class="prefs">Analytics preferences</button><aside aria-label="Analytics preferences"><strong>Allow website analytics?</strong><p>We use a browser ID to measure visits, clicks, country, device, scrolling and active time with Supabase. You can change this choice in Analytics preferences.</p><button>Decline</button><button>Allow</button></aside>'
 const panel=shadow.querySelector("aside"),[prefs,no,yes]=shadow.querySelectorAll("button")
 prefs.onclick=()=>{panel.hidden=false;no.focus()}
 panel.hidden=!!saved
 yes.onclick=()=>{localStorage.setItem(key,"yes");panel.hidden=true;start()}
 no.onclick=()=>{localStorage.setItem(key,"no");panel.hidden=true;localStorage.removeItem("pfVisitor");sessionStorage.removeItem("pfSession");sessionStorage.removeItem("pfTime");if(window.__launchbaseActive)location.reload()}
 if(saved==="yes")start()
})();`,
    { headers },
  );
}
