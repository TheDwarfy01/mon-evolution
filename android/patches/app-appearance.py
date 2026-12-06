#!/usr/bin/env python3
"""Install optional device-local app appearance in the assembled Android sources."""
from pathlib import Path
import shutil
import sys
root=Path(sys.argv[1])/'app/src/main'
assets=root/'assets'
html=assets/'index.html'
s=html.read_text(encoding='utf-8')
assert s.count('</body>')==1 and 'app-appearance.js' not in s
html.write_text(s.replace('</body>','<script src="app-appearance.js"></script>\n</body>'),encoding='utf-8')
shutil.copyfile('android/body/app-appearance.js',assets/'app-appearance.js')
java=root/'java/fr/monevolution/app/MainActivity.java'
s=java.read_text(encoding='utf-8')
anchor='    public class Bridge {'
assert s.count(anchor)==1
s=s.replace(anchor,'''    private void applyAppAppearance(String theme) {
        boolean systemDark=(getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)==android.content.res.Configuration.UI_MODE_NIGHT_YES;
        boolean light="white".equals(theme)||("system".equals(theme)&&!systemDark);
        int color=light?android.graphics.Color.WHITE:("blue".equals(theme)?android.graphics.Color.rgb(9,24,39):android.graphics.Color.BLACK);
        android.view.ViewGroup container=findViewById(android.R.id.content);
        if(container!=null&&container.getChildCount()>0)container.getChildAt(0).setBackgroundColor(color);
        if(web!=null)web.setBackgroundColor(color);
        android.view.Window win=getWindow();
        if(android.os.Build.VERSION.SDK_INT>=30){
            android.view.WindowInsetsController controller=win.getInsetsController();
            if(controller!=null){
                int mask=android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                controller.setSystemBarsAppearance(light?mask:0,mask);
            }
        }else{
            android.view.View decor=win.getDecorView();
            int mask=android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if(android.os.Build.VERSION.SDK_INT>=26)mask|=android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            int flags=decor.getSystemUiVisibility();
            decor.setSystemUiVisibility(light?flags|mask:flags&~mask);
        }
        if(android.os.Build.VERSION.SDK_INT<35){win.setStatusBarColor(color);win.setNavigationBarColor(color);}
    }
    public class Bridge {
        @JavascriptInterface public String getAppearanceTheme(){
            return getPreferences(MODE_PRIVATE).getString("app_appearance_theme","blue");
        }
        @JavascriptInterface public void setAppearanceTheme(String theme){
            if(theme==null||!theme.matches("blue|black|white|system"))return;
            getPreferences(MODE_PRIVATE).edit().putString("app_appearance_theme",theme).apply();
            runOnUiThread(()->applyAppAppearance(theme));
        }
''')
anchor='        web.loadUrl("file:///android_asset/index.html");'
assert s.count(anchor)==1
s=s.replace(anchor,'        applyAppAppearance(getPreferences(MODE_PRIVATE).getString("app_appearance_theme","blue"));\n'+anchor)
java.write_text(s,encoding='utf-8')
