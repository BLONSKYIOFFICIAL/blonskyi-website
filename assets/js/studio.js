(() => {
  "use strict";

  const presets = {
    midnight: { background:"#101722", surface:"#25364f", text:"#f3f0eb", accent:"#b8c5d8", light_background:"#f3f0eb", light_text:"#101722", muted:"#59616c" },
    monochrome: { background:"#101010", surface:"#292929", text:"#f7f7f7", accent:"#c7c7c7", light_background:"#f2f2f2", light_text:"#171717", muted:"#666666" },
    warm: { background:"#211c19", surface:"#46382f", text:"#f4eee7", accent:"#d6b99a", light_background:"#f1e8dc", light_text:"#29211c", muted:"#78695c" },
    electric: { background:"#0b1020", surface:"#17264b", text:"#f5f7ff", accent:"#78d7ff", light_background:"#edf5fb", light_text:"#10182b", muted:"#61718a" },
    forest: { background:"#101b18", surface:"#243b32", text:"#edf3ed", accent:"#b6d0b4", light_background:"#e9f0e7", light_text:"#17231d", muted:"#637568" },
    lavender: { background:"#171522", surface:"#302a45", text:"#f2eff9", accent:"#c9b8f2", light_background:"#f0edf7", light_text:"#211c30", muted:"#716a83" }
  };

  const labels = {
    background:"Основний фон", surface:"Фон блоків", text:"Основний текст",
    accent:"Акцент", light_background:"Світлий фон",
    light_text:"Текст на світлому", muted:"Другорядний текст"
  };

  const state = {
    palette:"electric",
    selected:"accent",
    colors:{...presets.electric},
    original:{...presets.electric}
  };

  const $ = (id) => document.getElementById(id);
  const clamp = (value,min,max) => Math.min(max,Math.max(min,value));
  const hexToRgb = (hex) => {
    const clean = hex.replace("#","");
    return {r:parseInt(clean.slice(0,2),16),g:parseInt(clean.slice(2,4),16),b:parseInt(clean.slice(4,6),16)};
  };
  const rgbToHex = ({r,g,b}) => "#" + [r,g,b].map(v=>Math.round(v).toString(16).padStart(2,"0")).join("").toUpperCase();
  const rgbToHsl = ({r,g,b}) => {
    r/=255;g/=255;b/=255;
    const max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;
    let h=0,s=0,l=(max+min)/2;
    if(delta){
      s=delta/(1-Math.abs(2*l-1));
      switch(max){case r:h=((g-b)/delta)%6;break;case g:h=(b-r)/delta+2;break;default:h=(r-g)/delta+4;}
      h*=60;if(h<0)h+=360;
    }
    return {h:Math.round(h),s:Math.round(s*100),l:Math.round(l*100)};
  };
  const hslToHex = (h,s,l) => {
    s/=100;l/=100;
    const c=(1-Math.abs(2*l-1))*s;
    const x=c*(1-Math.abs((h/60)%2-1));
    const m=l-c/2;
    let rgb;
    if(h<60)rgb=[c,x,0];else if(h<120)rgb=[x,c,0];else if(h<180)rgb=[0,c,x];else if(h<240)rgb=[0,x,c];else if(h<300)rgb=[x,0,c];else rgb=[c,0,x];
    return rgbToHex({r:(rgb[0]+m)*255,g:(rgb[1]+m)*255,b:(rgb[2]+m)*255});
  };
  const validHex = (value) => /^#[0-9a-f]{6}$/i.test(value);

  function syncLivePreview(){
    const frame=$("live-site-preview");
    if(!frame || !frame.contentWindow) return;
    frame.contentWindow.postMessage({
      type:"BLONSKYI_STUDIO_PREVIEW",
      colors:state.colors,
      bodyFont:"DM Sans",
      displayFont:"Playfair Display",
      baseSize:"17px"
    }, window.location.origin);
  }

  function applyPreview(){
    const c=state.colors;
    const root=document.documentElement;
    root.style.setProperty("--preview-bg",c.background);
    root.style.setProperty("--preview-surface",c.surface);
    root.style.setProperty("--preview-text",c.text);
    root.style.setProperty("--preview-accent",c.accent);
    root.style.setProperty("--preview-light-bg",c.light_background);
    root.style.setProperty("--preview-light-text",c.light_text);
    root.style.setProperty("--preview-muted",c.muted);
    document.querySelectorAll(".color-row").forEach((row)=>{
      const key=row.dataset.color;
      row.classList.toggle("selected",key===state.selected);
      row.querySelector(".color-dot").style.setProperty("--swatch",c[key]);
      row.querySelector("code").textContent=c[key].toUpperCase();
    });
    document.querySelectorAll(".preset-card").forEach((card)=>{
      card.classList.toggle("active",card.dataset.palette===state.palette);
      const swatches=card.querySelectorAll(".swatches i");
      const palette=presets[card.dataset.palette];
      [palette.background,palette.surface,palette.accent].forEach((color,index)=>swatches[index].style.background=color);
    });
    const selected=c[state.selected];
    $("selected-color-name").textContent=labels[state.selected];
    $("selected-hex").textContent=selected.toUpperCase();
    $("color-picker").value=selected;
    $("hex-input").value=selected.toUpperCase();
    const hsl=rgbToHsl(hexToRgb(selected));
    $("hue-slider").value=hsl.h;
    $("saturation-slider").value=hsl.s;
    $("lightness-slider").value=hsl.l;
    $("hue-value").textContent=hsl.h+"°";
    $("saturation-value").textContent=hsl.s+"%";
    $("lightness-value").textContent=hsl.l+"%";
    syncLivePreview();
  }

  function markCustom(){
    state.palette="custom";
    applyPreview();
  }

  function selectPreset(name){
    if(!presets[name])return;
    state.palette=name;
    state.colors={...presets[name]};
    applyPreview();
  }

  function exportYaml(){
    const isCustom=state.palette==="custom";
    const lines=[
      "palette: "+(isCustom?"custom":state.palette),
      "custom_colors_enabled: "+(isCustom?"true":"false"),
      "colors:",
      ...Object.entries(state.colors).map(([key,value])=>"  "+key+": \""+value.toUpperCase()+"\"")
    ];
    return lines.join("\n");
  }

  document.querySelectorAll(".preset-card").forEach((button)=>{
    button.addEventListener("click",()=>selectPreset(button.dataset.palette));
  });
  document.querySelectorAll(".color-row").forEach((button)=>{
    button.addEventListener("click",()=>{state.selected=button.dataset.color;applyPreview();});
  });

  $("color-picker").addEventListener("input",(event)=>{
    state.colors[state.selected]=event.target.value.toUpperCase();
    markCustom();
  });
  $("hex-input").addEventListener("change",(event)=>{
    const value=event.target.value.trim();
    if(!validHex(value)){event.target.value=state.colors[state.selected].toUpperCase();$("copy-status").textContent="Введи HEX у форматі #RRGGBB.";return;}
    state.colors[state.selected]=value.toUpperCase();
    markCustom();
    $("copy-status").textContent="";
  });
  ["hue","saturation","lightness"].forEach((key)=>{
    $(key+"-slider").addEventListener("input",()=>{
      const h=Number($("hue-slider").value),s=Number($("saturation-slider").value),l=Number($("lightness-slider").value);
      state.colors[state.selected]=hslToHex(h,s,l);
      markCustom();
      $("hue-value").textContent=h+"°";
      $("saturation-value").textContent=s+"%";
      $("lightness-value").textContent=l+"%";
    });
  });
  $("reset-button").addEventListener("click",()=>{
    state.palette="lavender";
    state.colors={...state.original};
    state.selected="accent";
    $("copy-status").textContent="Повернуто початкову лавандову палітру.";
    applyPreview();
  });
  $("copy-button").addEventListener("click",async()=>{
    const yaml=exportYaml();
    try{
      await navigator.clipboard.writeText(yaml);
      $("copy-status").textContent="Налаштування скопійовано. Перенеси їх у файл «Оформлення сайту» в Pages CMS.";
    }catch(error){
      const area=document.createElement("textarea");
      area.value=yaml;area.setAttribute("readonly","");area.style.position="absolute";area.style.left="-9999px";
      document.body.appendChild(area);area.select();
      const copied=document.execCommand("copy");area.remove();
      $("copy-status").textContent=copied?"Налаштування скопійовано. Перенеси їх у Pages CMS.":"Браузер заблокував копіювання. Виділи HEX-коди вручну.";
    }
  });

  const frame=$("live-site-preview");
  if(frame) frame.addEventListener("load",syncLivePreview);
  document.querySelectorAll("[data-preview-width]").forEach((button)=>{
    button.addEventListener("click",()=>{
      document.querySelectorAll("[data-preview-width]").forEach((item)=>{
        const active=item===button;
        item.classList.toggle("active",active);
        item.setAttribute("aria-pressed",String(active));
      });
      if(frame) frame.style.width=button.dataset.previewWidth;
    });
  });

  applyPreview();
})();