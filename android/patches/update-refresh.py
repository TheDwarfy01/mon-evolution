#!/usr/bin/env python3
"""Refresh update status on resume and periodically while foregrounded."""
from pathlib import Path
import sys
root=Path(sys.argv[1])/'app/src/main'
html=root/'assets/index.html'
s=html.read_text(encoding='utf-8')
def replace(old,new):
 global s
 assert s.count(old)==1,old
 s=s.replace(old,new)
replace(' const installed="'+sys.argv[2]+'";',' const installed=window.AndroidBackup?.installedAppVersion?.()||"'+sys.argv[2]+'";')
replace("const latest=String(version||''),installed='"+sys.argv[2]+"';","const latest=String(version||''),installed=window.AndroidBackup?.installedAppVersion?.()||'"+sys.argv[2]+"';")
replace(" let syncStarted=false,updateStarted=false;"," let syncStarted=false,updateStarted=false;\n let checking=false,lastAttempt=0;\n const requestVersion=(force=false)=>{\n  if(checking&&Date.now()-lastAttempt<30000)return;\n  if(!force&&Date.now()-lastAttempt<60000)return;\n  if(!window.AndroidBackup?.checkLatestVersion){update.textContent='Version · Vérification indisponible';return;}\n  checking=true;lastAttempt=Date.now();\n  if(!update.classList.contains('available'))update.textContent='Version · Vérification…';\n  AndroidBackup.checkLatestVersion();\n };\n window.refreshAppVersion=()=>requestVersion(false);")
replace("  if(typeof oldReceived==='function')oldReceived(version);","  checking=false;\n  if(typeof oldReceived==='function')oldReceived(version);")
replace("  } else {update.onclick=null;update.removeAttribute('role');update.removeAttribute('tabindex');update.onkeydown=null}","  } else {bindRefresh();}")
replace(" const oldFailed=window.updateVersionFailed;"," function bindRefresh(){\n  update.setAttribute('role','button');update.tabIndex=0;update.onclick=()=>requestVersion(true);\n  update.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();update.click()}};\n }\n bindRefresh();\n const oldFailed=window.updateVersionFailed;")
replace("  if(typeof oldFailed==='function')oldFailed();","  checking=false;\n  if(typeof oldFailed==='function')oldFailed();\n  if(update.classList.contains('available'))return;")
replace("  update.classList.remove('available');update.onclick=null;","  update.classList.remove('available');bindRefresh();")
replace("""   if(window.AndroidBackup?.checkLatestVersion){
    update.textContent='Version · Vérification…';
    AndroidBackup.checkLatestVersion();
   }else update.textContent='Version · Vérification indisponible';""","""   requestVersion(true);""")
anchor=""" if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});
 else start();"""
replace(anchor,anchor+"""
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)requestVersion(false);});
 window.addEventListener('focus',()=>requestVersion(false));
 setInterval(()=>{if(!document.hidden)requestVersion(false);},5*60*1000);
""")
html.write_text(s,encoding='utf-8')
# Compact status previously interpreted "indisponible" as "disponible".
top=root/'assets/status-topbar.js'
s=top.read_text(encoding='utf-8')
assert "/disponible/i.test(main)" in s
s=s.replace("/disponible/i.test(main)","/\\bdisponible\\b/i.test(main)")
s=s.replace("short='Version ↑'","short='Version ↑'+(main.match(/v[0-9.]+/)?.[0]?.slice(1)||'')")
top.write_text(s,encoding='utf-8')
java=root/'java/fr/monevolution/app/MainActivity.java'
s=java.read_text(encoding='utf-8')
anchor='        @JavascriptInterface public void checkLatestVersion() {'
assert s.count(anchor)==1
s=s.replace(anchor,'''        @JavascriptInterface public String installedAppVersion() {
            try {return getPackageManager().getPackageInfo(getPackageName(),0).versionName;}
            catch(Exception e){return "";}
        }
        @JavascriptInterface public void checkLatestVersion() {''')
anchor='''        @JavascriptInterface public void checkLatestVersion() {
            io.execute(() -> {'''
assert s.count(anchor)==1
s=s.replace(anchor,'''        @JavascriptInterface public void checkLatestVersion() {
            if(!updateCheckBusy.compareAndSet(false,true))return;
            new Thread(() -> {''')
anchor='''                    String ver=version.substring(1);
                    runOnUiThread(() -> web.evaluateJavascript("receiveUpdateVersion("+JSONObject.quote(ver)+")",null));'''
assert s.count(anchor)==1
s=s.replace(anchor,'''                    String ver=version.substring(1);
                    JSONArray assets=release.optJSONArray("assets");
                    boolean apk=false;
                    if(assets!=null)for(int i=0;i<assets.length();i++){
                        JSONObject asset=assets.optJSONObject(i);
                        if(asset!=null&&("Mon_Evolution_IMC_v"+ver+".apk").equals(asset.optString("name"))
                           &&asset.optLong("size")>0)apk=true;
                    }
                    if(!apk)throw new Exception("Release APK unavailable");
                    runOnUiThread(() -> web.evaluateJavascript("receiveUpdateVersion("+JSONObject.quote(ver)+")",null));''')
anchor='''                    runOnUiThread(() -> web.evaluateJavascript("updateVersionFailed()",null));
                }
            });
        }'''
assert s.count(anchor)==1
s=s.replace(anchor,'''                    runOnUiThread(() -> web.evaluateJavascript("updateVersionFailed()",null));
                }finally{updateCheckBusy.set(false);}
            },"imc-update-check").start();
        }''')
anchor='    public class Bridge {'
assert s.count(anchor)==1
s=s.replace(anchor,'''    private final java.util.concurrent.atomic.AtomicBoolean updateCheckBusy=new java.util.concurrent.atomic.AtomicBoolean(false);
    @Override protected void onResume(){
        super.onResume();
        if(web!=null&&appPageReady)web.evaluateJavascript("window.refreshAppVersion?.()",null);
    }
    public class Bridge {''')
anchor='        c.setRequestProperty("Accept","application/vnd.github+json");'
assert s.count(anchor)==1
s=s.replace(anchor,'''        c.setUseCaches(false);
        c.setRequestProperty("Cache-Control","no-cache");
        c.setRequestProperty("Accept","application/vnd.github+json");''')
# A recent build from another branch can have a lower version tag.
anchor='''                    String raw = httpRead("https://api.github.com/repos/TheDwarfy01/mon-evolution/releases/latest", 200_000);
                    JSONObject release = new JSONObject(raw);'''
assert s.count(anchor)==1
s=s.replace(anchor,'''                    String raw = httpRead("https://api.github.com/repos/TheDwarfy01/mon-evolution/releases?per_page=30", 1_000_000);
                    JSONArray releases = new JSONArray(raw);
                    JSONObject release = null;
                    for(int i=0;i<releases.length();i++){
                        JSONObject item=releases.optJSONObject(i);
                        if(item==null||item.optBoolean("draft")||item.optBoolean("prerelease"))continue;
                        String tag=item.optString("tag_name");
                        if(!tag.matches("v[0-9]+(\\\\.[0-9]+){1,3}"))continue;
                        JSONArray files=item.optJSONArray("assets");
                        boolean valid=false;
                        if(files!=null)for(int k=0;k<files.length();k++){
                            JSONObject file=files.optJSONObject(k);
                            if(file!=null&&("Mon_Evolution_IMC_"+tag+".apk").equals(file.optString("name"))&&file.optLong("size")>0)valid=true;
                        }
                        if(valid&&(release==null||compareReleaseTags(tag,release.optString("tag_name"))>0))release=item;
                    }
                    if(release==null)throw new Exception("No stable APK release");''')
anchor='    public class Bridge {'
assert s.count(anchor)==1
s=s.replace(anchor,'''    private static int compareReleaseTags(String a,String b){
        String[] x=a.substring(1).split("\\\\."),y=b.substring(1).split("\\\\.");
        for(int i=0;i<Math.max(x.length,y.length);i++){
            int cmp=Integer.compare(i<x.length?Integer.parseInt(x[i]):0,i<y.length?Integer.parseInt(y[i]):0);
            if(cmp!=0)return cmp;
        }
        return 0;
    }
    public class Bridge {''')
java.write_text(s,encoding='utf-8')
