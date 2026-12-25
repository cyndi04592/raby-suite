'use strict';
/* 剪映專業版草稿（v438，自己寫的）：把一份簡單的時間軸描述變成剪映的草稿檔。
   剪映 6 版以後自己存的專案檔有加密，讀不回來；但是沒加密的草稿照樣打得開，所以只做「送過去」。
   格式沒有官方文件，欄位和特效編號參考開源專案 pyJianYingDraft（Apache-2.0）公開的對照表，剪映改版可能會失效。
   rabyJY.build({name,w,h,fps,tracks,cover}) → {content,meta}（兩個 JSON 物件）
     tracks：由下往上 [{kind:'v'|'a'|'t',mute,segs:[…]}]，seg：
       {mat:{path,name,kind:'video'|'photo'|'audio',w,h,dur}, start,dur,in,speed,vol,fadeIn,fadeOut,visible,tone 音調跟著速度變,
        x,y（-1～1，畫布一半為單位，往右、往上是正的）,sx,sy,rot（度，順時針）,al,flip, kf:{x,y,sx,sy,rot,al,vol:[[秒,值]…]},
        crop:{l,t,r,b 0-1},mask:{k:'circle'|'rect',cx,cy,w,h,round,feather,inv},blend,key:{col,amt},blur 模糊背景,tr:{k,d}（跟下一段之間）}
       文字 seg：{text,start,dur,size（剪映字級）,color,bold,stroke:{c,w},bg:{c,a},font,x,y,kf:{x,y,sx},anim:[進場,秒],out:[出場,秒]}
   rabyJY.mov(frames,w,h,fps)：把一格一格的 PNG 包成有透明背景的 MOV（QuickTime 的 PNG 影片），給會動的圖卡用。 */
(function(){
  const HOLD='##_draftpath_placeholder_0E685133-18CE-45ED-8CB8-2904A212EC80_##';/* 剪映自己會換成這份草稿的資料夾，所以整個資料夾搬到哪都找得到素材 */
  const id=()=>crypto.randomUUID?crypto.randomUUID().toUpperCase():'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g,()=>(Math.random()*16|0).toString(16)).toUpperCase();
  const us=t=>Math.round(t*1e6),rgb=h=>{const n=parseInt(String(h||'#ffffff').replace('#','').slice(0,6),16)||0;return[(n>>16)/255,(n>>8&255)/255,(n&255)/255];};
  /* 轉場：[名稱, effect_id, resource_id, 會重疊] */
  const TR={fade:['叠化','322577','6724845717472416269',1],blur:['模糊','4212596','6911569618171597320',1],black:['闪黑','321493','6724239388189921806',0],white:['闪白','322575','6724845376098013708',0],glow:['泛白','4202528','6949828109663212045',0],
    left:['向左','359529','6724227717195108867',0],right:['向右','359527','6724227599616184836',0],up:['向上','359459','6724227090872275463',0],down:['向下','359449','6724227330190873100',0],
    wipeR:['向右擦除','2917284','6724849898857959950',1],wipeL:['向左擦除','2917283','6724849999336706573',1],wipeD:['向下擦除','2917282','6724849752921346573',1],wipeU:['向上擦除','2917281','6724849456891564557',1],
    circle:['圆形遮罩','2916676','6725767129519362573',1],scan:['圆形扫描','813992','6851775006418932238',1],split:['分割','4211683','6968372308419285540',1],blinds:['百叶窗','521326','6789847331060584974',1],
    zoom:['推近','359359','6724226861666144779',0],spin:['顺时针旋转','359421','6724226684721041932',1],whip:['横向模糊','97482744','7450031573958660645',1],stretch:['向左拉伸','4211781','6987201429622493732',1],glitch:['故障','2918080','6725771847444468236',0],pixel:['马赛克','4212631','6724866519022440967',1]};
  const MIX={multiply:['正片叠底','871333','6758325895519277582'],dodge:['颜色减淡','871334','6758325800031752712'],burn:['颜色加深','871335','6758325724848853518'],soft:['柔光','871337','6758325439212556814'],hard:['强光','871338','6758325264670790152'],screen:['滤色','871339','6758325170760323597'],overlay:['叠加','871340','6758324989931295240'],lighten:['变亮','871341','6758324919789949453'],darken:['变暗','871342','6758324839670354445']};
  const MASK={circle:['圆形','circle','6791700663249146381'],rect:['矩形','rectangle','6791700809454195207']};
  const TIN={fade:['渐显','1644304','6724916044072227332'],pop:['弹入','1644313','6887482184844710413'],up:['向上滑动','1644267','6763470111253729803'],left:['向右滑动','1644266','6724920136056181256'],zoom:['缩小','1644263','6724921217721045515'],type:['打字机 I','1644275','6724920249654710791']};
  const TOUT={fade:['渐隐','1644600','6724919382104871427'],pop:['弹出','1644648','6887482090351235592'],up:['向下滑动','1644606','6724919284893487619'],left:['向左滑动','1644613','6763873602476446221'],zoom:['放大','1644603','6724919767200698884'],type:['渐隐','1644600','6724919382104871427']};
  const KT={x:'KFTypePositionX',y:'KFTypePositionY',sx:'KFTypeScaleX',sy:'KFTypeScaleY',rot:'KFTypeRotation',al:'KFTypeAlpha',vol:'KFTypeVolume'};
  const LISTS='ai_translates audio_balances audio_effects audio_fades audio_track_indexes audios beats canvases chromas color_curves common_mask digital_humans drafts effects flowers green_screens handwrites hsl images log_color_wheels loudnesses manual_deformations masks material_animations material_colors multi_language_refs placeholders plugin_effects primary_color_wheels realtime_denoises shapes smart_crops smart_relights sound_channel_mappings speeds stickers tail_leaders text_templates texts time_marks transitions video_effects video_trackings videos vocal_beautifys vocal_separations'.split(' ');
  function build(o){const M={};LISTS.forEach(k=>M[k]=[]);const mats=new Map(),now=Date.now()*1000,mac=/Mac|iP(hone|ad)/.test(navigator.platform||'');let end=0;
    /* 素材：同一個檔、同一種裁切只列一次 */
    const media=(m,c)=>{const cr=c&&(c.l||c.t||c.r||c.b)?c:null,k=m.kind+'|'+m.path+'|'+(cr?[cr.l,cr.t,cr.r,cr.b].join():'');if(mats.has(k))return mats.get(k);const i=id();mats.set(k,i);
      if(m.kind==='audio')M.audios.push({app_id:0,category_id:'',category_name:'local',check_flag:3,copyright_limit_type:'none',duration:us(m.dur),effect_id:'',formula_id:'',id:i,local_material_id:i,music_id:i,name:m.name,path:m.path,source_platform:0,type:'extract_music',wave_points:[]});
      else{const l=cr?cr.l:0,t=cr?cr.t:0,r=cr?1-cr.r:1,b=cr?1-cr.b:1;M.videos.push({audio_fade:null,category_id:'',category_name:'local',check_flag:63487,crop:{upper_left_x:l,upper_left_y:t,upper_right_x:r,upper_right_y:t,lower_left_x:l,lower_left_y:b,lower_right_x:r,lower_right_y:b},crop_ratio:'free',crop_scale:1,duration:m.kind==='photo'?10800000000:us(m.dur),height:Math.round(m.h),id:i,local_material_id:'',material_id:i,material_name:m.name,media_path:'',path:m.path,type:m.kind,width:Math.round(m.w)});}
      return i;};
    const eff=(q,x)=>({category_id:'',category_name:'',effect_id:q[1],name:q[0],platform:'all',resource_id:q[2],...x});
    const kfs=s=>Object.keys(KT).filter(k=>s.kf&&s.kf[k]&&s.kf[k].length>1).map(k=>({id:id(),keyframe_list:s.kf[k].map(q=>({curveType:'Line',graphID:'',left_control:{x:0,y:0},right_control:{x:0,y:0},id:id(),time_offset:us(q[0]),values:[+q[1].toFixed(5)]})),material_id:'',property_type:KT[k]}));
    const tracks=o.tracks.filter(t=>t.segs.length).map((t,ti)=>({attribute:t.mute?1:0,flag:0,id:id(),is_default_name:true,name:'',segments:t.segs.slice().sort((a,b)=>a.start-b.start).map(s=>{
        const a=us(s.start),z=Math.max(a+1000,us(s.start+s.dur)),d=z-a;end=Math.max(end,z);const refs=[],add=(k,v)=>{v.id=v.id||id();M[k].push(v);refs.push(v.id);return v;};
        const seg={enable_adjust:true,enable_color_correct_adjust:false,enable_color_curves:true,enable_color_match_adjust:false,enable_color_wheels:true,enable_lut:true,enable_smart_color_adjust:false,last_nonzero_volume:1,reverse:false,track_attribute:0,track_render_index:0,render_index:ti,visible:s.visible!==false,
          id:id(),target_timerange:{start:a,duration:d},common_keyframes:kfs(s),keyframe_refs:[],source_timerange:null,speed:1,volume:1,extra_material_refs:refs,is_tone_modify:!!s.tone};
        const uni=!(s.kf&&s.kf.sy)&&Math.abs((s.sy==null?s.sx==null?1:s.sx:s.sy)-(s.sx==null?1:s.sx))<1e-3;
        const clip=()=>{seg.clip={alpha:s.al==null?1:s.al,flip:{horizontal:!!s.flip,vertical:false},rotation:s.rot||0,scale:{x:s.sx==null?1:s.sx,y:s.sy==null?(s.sx==null?1:s.sx):s.sy},transform:{x:s.x||0,y:s.y||0}};seg.uniform_scale={on:uni,value:1};};
        if(t.kind==='t'){const n=s.text.length,st={fill:{alpha:1,content:{render_type:'solid',solid:{alpha:1,color:rgb(s.color)}}},range:[0,n],size:s.size,bold:!!s.bold,italic:false,underline:false,strokes:s.stroke?[{content:{solid:{alpha:1,color:rgb(s.stroke.c)}},width:s.stroke.w}]:[]};
          const mt={id:id(),content:JSON.stringify({styles:s.runs?s.runs.map(r=>({...st,fill:{alpha:1,content:{render_type:'solid',solid:{alpha:1,color:rgb(r.col)}}},range:[r.a,r.b],size:s.size*r.sc/100,bold:+r.w>=600})):[st],text:s.text}),typesetting:0,alignment:1,letter_spacing:0,line_spacing:.02,line_feed:1,line_max_width:.95,force_apply_line_max_width:false,check_flag:7|(s.stroke?8:0)|(s.bg?16:0),type:'text',global_alpha:1};
          if(s.bg)Object.assign(mt,{background_style:1,background_color:s.bg.c,background_alpha:s.bg.a,background_round_radius:.2,background_height:.14,background_width:.14,background_horizontal_offset:0,background_vertical_offset:0});
          M.texts.push(mt);seg.material_id=mt.id;add('speeds',{curve_speed:null,mode:0,speed:1,type:'speed'});const an=[],A=(q,ty,st0,du)=>an.push({anim_adjust_params:null,platform:'all',panel:'',material_type:'sticker',name:q[0],id:q[1],type:ty,resource_id:q[2],start:st0,duration:du});
          if(s.anim&&TIN[s.anim[0]])A(TIN[s.anim[0]],'in',0,Math.min(d,us(s.anim[1])));if(s.out&&TOUT[s.out[0]]){const du=Math.min(d,us(s.out[1]));A(TOUT[s.out[0]],'out',d-du,du);}
          if(an.length)add('material_animations',{type:'sticker_animation',multi_language_current:'none',animations:an});clip();return seg;}
        const ph=s.mat.kind==='photo',sp=ph?1:s.speed||1,mx=us(s.mat.dur||0);let i0=ph?0:us(s.in||0),n=Math.round(d*sp);if(!ph){i0=Math.max(0,Math.min(i0,mx-1000));n=Math.max(1000,Math.min(n,mx-i0));}
        seg.material_id=media(s.mat,s.crop);seg.source_timerange={start:i0,duration:n};const v=ph?1:n/d;seg.speed=Math.abs(v-sp)<.002?sp:v;add('speeds',{curve_speed:null,mode:0,speed:seg.speed,type:'speed'});seg.volume=s.vol==null?1:s.vol;seg.last_nonzero_volume=seg.volume||1;
        if(!ph&&(s.fadeIn>0||s.fadeOut>0))add('audio_fades',{fade_in_duration:us(s.fadeIn||0),fade_out_duration:us(s.fadeOut||0),fade_type:0,type:'audio_fade'});
        if(t.kind==='a')return seg;clip();seg.hdr_settings={intensity:1,mode:1,nits:1000};
        if(s.blur)add('canvases',{type:'canvas_blur',blur:.375,color:'#00000000',source_platform:0});
        if(s.key)add('chromas',{color:s.key.col.toLowerCase()+'ff',edge_smooth_value:0,intensity_value:s.key.amt,shadow_value:0,should_transfer_color:true,spill_value:0,type:'chroma',version:'v2'});
        if(s.blend&&MIX[s.blend])add('effects',eff(MIX[s.blend],{type:'mix_mode',value:1,apply_target_type:0,source_platform:0,sub_type:'none',time_range:null}));
        if(s.mask&&MASK[s.mask.k]){const q=MASK[s.mask.k],k=s.mask,cf={aspectRatio:1,centerX:k.cx||0,centerY:k.cy||0,feather:k.feather||0,height:k.h,invert:!!k.inv,rotation:0,roundCorner:k.round||0,width:k.w},m0={config:cf,id:id(),name:q[0],platform:'all',position_info:'',resource_type:q[1],resource_id:q[2],type:'mask'};
          M.masks.push(m0);M.common_mask.push({...m0,category:'video',category_id:'jichu',category_name:'基础',is_old_version:false,loader_work_space:'',panel:'',source_platform:0,track_segment:'',text_config:{align_type:15,bold_width:0,char_spacing:0,content:'',font_name:'',font_path:'',font_resource_id:'',font_size:15,has_underline:false,italic_degree:0,line_gap:0,scale:1},config:{...cf,expansion:0}});refs.push(m0.id);}
        if(s.tr&&TR[s.tr.k])add('transitions',eff(TR[s.tr.k],{duration:us(s.tr.d),is_overlap:!!TR[s.tr.k][3],type:'transition'}));
        return seg;}),type:{v:'video',a:'audio',t:'text'}[t.kind]}));
    const plat={app_id:3704,app_source:'lv',app_version:'5.9.0',os:mac?'mac':'windows'},did=id();
    const content={canvas_config:{height:o.h,ratio:'original',width:o.w},color_space:0,config:{adjust_max_index:1,attachment_info:[],combination_max_index:1,export_range:null,extract_audio_last_index:1,lyrics_recognition_id:'',lyrics_sync:true,lyrics_taskinfo:[],maintrack_adsorb:!!o.magnet,material_save_mode:0,multi_language_current:'none',multi_language_list:[],multi_language_main:'none',multi_language_mode:'none',original_sound_last_index:1,record_audio_last_index:1,sticker_max_index:1,subtitle_keywords_config:null,subtitle_recognition_id:'',subtitle_sync:true,subtitle_taskinfo:[],system_font_list:[],video_mute:false,zoom_info_params:null},
      cover:null,create_time:0,duration:end,extra_info:null,fps:o.fps||30,free_render_index_mode_on:false,group_container:null,id:did,keyframe_graph_list:[],keyframes:{adjusts:[],audios:[],effects:[],filters:[],handwrites:[],stickers:[],texts:[],videos:[]},last_modified_platform:plat,platform:plat,materials:M,mutable_config:null,name:'',new_version:'110.0.0',relationships:[],render_index_track_mode_on:false,retouch_cover:null,source:'default',static_cover_image_path:'',time_marks:null,tracks,update_time:0,version:360000};
    const meta={cloud_package_completed_time:'',draft_cloud_capcut_purchase_info:'',draft_cloud_last_action_download:false,draft_cloud_materials:[],draft_cloud_purchase_info:'',draft_cloud_template_id:'',draft_cloud_tutorial_info:'',draft_cloud_videocut_purchase_info:'',draft_cover:o.cover?'draft_cover.jpg':'',draft_deeplink_url:'',draft_enterprise_info:{draft_enterprise_extra:'',draft_enterprise_id:'',draft_enterprise_name:'',enterprise_material:[]},draft_fold_path:'',draft_id:did,draft_is_ai_packaging_used:false,draft_is_ai_shorts:false,draft_is_ai_translate:false,draft_is_article_video_draft:false,draft_is_from_deeplink:'false',draft_is_invisible:false,draft_materials:[0,1,2,3,6,7,8].map(type=>({type,value:[]})),draft_materials_copied_info:[],draft_name:o.name||'',draft_new_version:'',draft_removable_storage_device:'',draft_root_path:'',draft_segment_extra_info:[],draft_type:'',tm_draft_cloud_completed:'',tm_draft_cloud_modified:0,tm_draft_create:now,tm_draft_modified:now,tm_draft_removed:0,tm_duration:end};
    return{content,meta};}
  /* 透明背景 MOV：每格一張 PNG，一樣的格子只存一次 */
  async function mov(frames,w,h,fps){const te=new TextEncoder(),u32=(...v)=>{const b=new Uint8Array(v.length*4),d=new DataView(b.buffer);v.forEach((x,i)=>d.setUint32(i*4,x>>>0));return b;},u16=(...v)=>{const b=new Uint8Array(v.length*2),d=new DataView(b.buffer);v.forEach((x,i)=>d.setUint16(i*2,x&65535));return b;};
    const cat=a=>{const b=new Uint8Array(a.reduce((n,x)=>n+x.length,0));let o=0;a.forEach(x=>{b.set(x,o);o+=x.length;});return b;},box=(t,...p)=>{const b=cat(p);return cat([u32(b.length+8),te.encode(t),b]);},z=n=>new Uint8Array(n),MX=u32(65536,0,0,0,65536,0,0,0,0x40000000);
    const uniq=new Map(),off=[],size=[],parts=[];let pos=20+16;for(const f of frames){let e=uniq.get(f);if(!e){e=[pos,f.size];uniq.set(f,e);parts.push(f);pos+=f.size;}off.push(e[0]);size.push(e[1]);}
    const ts=600*fps,per=600,N=frames.length,D=N*per,name=cat([Uint8Array.of(3),te.encode('PNG'),z(28)]);
    const entry=box('png ',z(6),u16(1),u16(0,0),te.encode('RIDE'),u32(0,1023),u16(w,h),u32(0x480000,0x480000,0),u16(1),name,u16(32,0xffff));
    const stbl=box('stbl',box('stsd',u32(0,1),entry),box('stts',u32(0,1,N,per)),box('stsc',u32(0,1,1,1,1)),box('stsz',u32(0,0,N,...size)),box('stco',u32(0,N,...off)));
    const hd=(a,b)=>box('hdlr',u32(0),te.encode(a+b),z(12),z(1));
    const moov=box('moov',box('mvhd',u32(0,0,0,ts,D,65536),u16(256),z(10),MX,z(24),u32(2)),box('trak',box('tkhd',u32(15,0,0,1,0,D),z(8),u16(0,0,0,0),MX,u32(w*65536,h*65536)),box('mdia',box('mdhd',u32(0,0,0,ts,D),u16(0,0)),hd('mhlr','vide'),box('minf',box('vmhd',u32(1),u16(64,32768,32768,32768)),hd('dhlr','url '),box('dinf',box('dref',u32(0,1),box('url ',u32(1)))),stbl))));
    const mdLen=pos-20,md=cat([u32(1),te.encode('mdat'),u32(Math.floor(mdLen/4294967296),mdLen)]);
    if(pos>4294967295)throw new Error('動畫太長了，請縮短一點');
    return new Blob([box('ftyp',te.encode('qt  '),u32(0x20050300),te.encode('qt  ')),md,...parts,moov],{type:'video/quicktime'});}
  window.rabyJY={build,mov,HOLD,TR,MIX,TIN};
})();
