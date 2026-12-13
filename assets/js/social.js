/* Social media links, edited in admin.html (Social links) and stored in Supabase site_content:
   social_links = [{icon, name, handle, url}], plus the section text social_eyebrow / social_top / social_big / social_lede.
   Used by the site (assets/js/site.js), the admin panel and the build (scripts/build-site.mjs). */
(function(root){
  var PLATFORMS=[
    ['fab fa-github','GitHub'],['fab fa-linkedin','LinkedIn'],['fab fa-facebook','Facebook'],['fab fa-x-twitter','X (Twitter)'],
    ['fab fa-twitter','Twitter (bird)'],['fab fa-instagram','Instagram'],['fab fa-youtube','YouTube'],['fab fa-tiktok','TikTok'],
    ['fab fa-threads','Threads'],['fab fa-upwork','Upwork'],['fab fa-fiverr','Fiverr'],['fab fa-whatsapp','WhatsApp'],
    ['fab fa-telegram','Telegram'],['fab fa-discord','Discord'],['fab fa-behance','Behance'],['fab fa-dribbble','Dribbble'],
    ['fab fa-pinterest','Pinterest'],['fab fa-reddit','Reddit'],['fab fa-medium','Medium'],['fab fa-stack-overflow','Stack Overflow'],
    ['fab fa-dev','DEV'],['fab fa-codepen','CodePen'],['fab fa-twitch','Twitch'],['fab fa-snapchat','Snapchat'],
    ['fab fa-google','Google Business'],['fas fa-envelope','Email'],['fas fa-globe','Website'],['fas fa-link','Other link']
  ];
  var DEFAULTS={
    social_eyebrow:'Follow Me',social_top:'Find me',social_big:'Online',
    social_lede:'Follow my work, see what I am building and get in touch on the platform you use most.',
    social_links:[
      {icon:'fab fa-github',name:'GitHub',handle:'MDLIMONALI100',url:'https://github.com/MDLIMONALI100/LIMON'},
      {icon:'fab fa-linkedin',name:'LinkedIn',handle:'md-limon-ali-bd',url:'https://www.linkedin.com/in/md-limon-ali-bd/'},
      {icon:'fab fa-facebook',name:'Facebook',handle:'mdlimonalibd',url:'https://www.facebook.com/mdlimonalibd'},
      {icon:'fab fa-x-twitter',name:'X (Twitter)',handle:'@mdlimonali100',url:'https://x.com/mdlimonali100'},
      {icon:'fab fa-upwork',name:'Upwork',handle:'Md Limon Ali',url:'https://www.upwork.com/freelancers/~01fad5e7c367f29102'},
      {icon:'fab fa-instagram',name:'Instagram',handle:'@choco.boy.1100',url:'https://www.instagram.com/choco.boy.1100/'}
    ]
  };
  var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c];});};
  var label=function(icon){for(var i=0;i<PLATFORMS.length;i++)if(PLATFORMS[i][0]===icon)return PLATFORMS[i][1];return 'Link';};
  /* accept https://, mailto: and tel:; "example.com/me" becomes https://example.com/me; anything else is dropped */
  function cleanUrl(u){
    u=String(u||'').trim();
    if(/^(https?:\/\/|mailto:|tel:)/i.test(u))return u;
    if(/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(u))return 'https://'+u;
    if(/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(u))return 'mailto:'+u;
    return '';
  }
  function clean(list){
    return (Array.isArray(list)?list:[]).map(function(l){
      l=l||{};var icon=/^(fab|fas) fa-[a-z0-9-]+$/.test(l.icon||'')?l.icon:'fas fa-link';
      return {icon:icon,name:String(l.name||'').trim()||label(icon),handle:String(l.handle||'').trim(),url:cleanUrl(l.url)};
    }).filter(function(l){return l.url;});
  }
  var ext=function(u){return /^https?:/i.test(u);};
  var attrs=function(l){return ' href="'+esc(l.url)+'"'+(ext(l.url)?' target="_blank" rel="noopener me"':'');};
  /* small round icons: the side rail on every page and the row under the name on the front page */
  function icons(list,cls){
    return clean(list).map(function(l){return '<a'+attrs(l)+(cls?' class="'+cls+'"':'')+' aria-label="'+esc(l.name)+'"><i class="'+l.icon+'"></i></a>';}).join('');
  }
  /* the "Find me online" cards */
  function cards(list){
    return clean(list).map(function(l){
      return '<a class="social-card"'+attrs(l)+'><span class="social-card-ic" aria-hidden="true"><i class="'+l.icon+'"></i></span><span class="social-card-txt"><strong>'+esc(l.name)+'</strong>'+(l.handle?'<span>'+esc(l.handle)+'</span>':'')+'</span><i class="fas fa-arrow-up-right-from-square social-card-go" aria-hidden="true"></i>'+(ext(l.url)?'<span class="sr-only"> (opens in a new tab)</span>':'')+'</a>';
    }).join('');
  }
  /* profile URLs for JSON-LD sameAs (not email, phone or chat links) */
  function sameAs(list){return clean(list).map(function(l){return l.url;}).filter(function(u){return ext(u)&&!/(wa\.me|whatsapp\.com|t\.me\/\+)/i.test(u);});}
  var api={PLATFORMS:PLATFORMS,DEFAULTS:DEFAULTS,clean:clean,cleanUrl:cleanUrl,icons:icons,cards:cards,sameAs:sameAs,label:label,esc:esc};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SOCIAL=api;
})(typeof window!=='undefined'?window:globalThis);
