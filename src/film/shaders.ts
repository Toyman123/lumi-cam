export const VERTEX = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1.,0.,1.); }`

/** Keeps only the bright parts of the photo, in linear light, for the glow. */
export const BRIGHT = `#version 300 es
precision highp float; uniform sampler2D u_tex; uniform vec2 u_size; out vec4 o;
void main(){ vec4 s = texture(u_tex, gl_FragCoord.xy/u_size); vec3 c = mix(vec3(1.), s.rgb, s.a);
 float m = max(c.r,max(c.g,c.b)); o = vec4(pow(c,vec3(2.2))*smoothstep(.62,.98,m),1.); }`

export const BLUR = `#version 300 es
precision highp float; uniform sampler2D u_tex; uniform vec2 u_size; uniform vec2 u_dir; uniform float u_sigma; out vec4 o;
void main(){ vec2 uv = gl_FragCoord.xy/u_size; vec3 a = vec3(0.); float w = 0.;
 for(int i=-24;i<=24;i++){ float x = float(i)/24.*2.6; float k = exp(-.5*x*x); a += texture(u_tex, uv+u_dir*x*u_sigma/u_size).rgb*k; w += k; }
 o = vec4(a/w,1.); }`

export const MIX = `#version 300 es
precision highp float; uniform sampler2D u_a; uniform sampler2D u_b; uniform vec2 u_size; out vec4 o;
void main(){ vec2 uv = gl_FragCoord.xy/u_size; o = vec4(texture(u_a,uv).rgb*.6+texture(u_b,uv).rgb*.7,1.); }`

/** The one shader behind the preview, the thumbnails and the saved file. */
export const FILM = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D u_src, u_glow, u_lut, u_stamp;
uniform vec2 u_out, u_tile; uniform vec4 u_photo, u_region, u_stampRect; uniform float u_flip;
uniform int u_original, u_frame, u_mono;
uniform float u_exposure, u_saturation, u_skin, u_flash;
uniform vec3 u_balance, u_shadows, u_highlights, u_glowTint, u_monoMix, u_grainFilm;
uniform vec2 u_hues[6];
uniform float u_grain, u_fade, u_glowAmt, u_vignette, u_leaks, u_seed;
out vec4 o;

uint pcg(uint v){ uint s = v*747796405u+2891336453u; uint w = ((s>>((s>>28u)+4u))^s)*277803737u; return (w>>22u)^w; }
float hash(ivec2 p, uint k){ return float(pcg(uint(p.x)+pcg(uint(p.y)+pcg(k))))/4294967295.; }
float noise(vec2 p, uint k){ vec2 i = floor(p), f = p-i; f = f*f*(3.-2.*f); ivec2 n = ivec2(i);
 return mix(mix(hash(n,k),hash(n+ivec2(1,0),k),f.x),mix(hash(n+ivec2(0,1),k),hash(n+ivec2(1,1),k),f.x),f.y)*2.-1.; }
// Grain is laid out in photo space. Layers finer than a pixel average out, as they would when a scan is shrunk.
float grain(vec2 q, float px, uint k){ float a = 0.; float f = 620./u_grainFilm.y; float w = .75;
 mat2 r = mat2(.8,.6,-.6,.8);
 for(int i=0;i<4;i++){ float cell = px/f; a += noise(r*q*f+37.*float(i+1),k+uint(i))*w*clamp(cell*.9,0.,1.); r = r*mat2(.8,.6,-.6,.8); f *= 1.9; w *= .92; }
 return a; }

float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
vec3 toHsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)); vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));
 float d=q.x-min(q.w,q.y); return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-6)),d/(q.x+1e-6),q.x); }
vec3 fromHsv(vec3 c){ vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.); return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y); }
vec3 curve(vec3 c){ c = clamp(c,0.,1.)*(255./256.)+.5/256.; return vec3(texture(u_lut,vec2(c.r,.5)).r,texture(u_lut,vec2(c.g,.5)).g,texture(u_lut,vec2(c.b,.5)).b); }

// k is the strength of the color shifts. Skin gets a lower k so faces stay believable.
vec3 grade(vec3 c, float k){
 vec3 h = toHsv(clamp(c,0.,1.)); float pos = h.x*6.; int a = int(floor(pos))%6; int b = (a+1)%6;
 vec2 band = mix(u_hues[a],u_hues[b],smoothstep(0.,1.,fract(pos))); float strength = smoothstep(.04,.22,h.y)*k;
 h.x = fract(h.x+band.x/360.*strength); h.y = clamp(h.y*mix(1.,band.y,strength),0.,1.); c = fromHsv(h);
 float l = luma(c); c = l+(c-l)*mix(1.,u_saturation,mix(.5,1.,k));
 vec3 cu = curve(c); vec3 even = c+(dot(curve(vec3(l)),vec3(1./3.))-l); c = mix(even,cu,mix(.45,1.,k));
 l = clamp(luma(c),0.,1.); c += (u_shadows*(1.-l)*(1.-l)*2.+u_highlights*l*l*1.6)*k; return c; }

float blob(vec2 p, vec2 at, vec2 r){ vec2 d = (p-at)/r; return exp(-dot(d,d)); }
vec3 leak(vec2 uv, float aspect, float amt){
 vec2 p = uv; float wob = noise(vec2(uv.y*2.3+3.,1.7),91u)*.05;
 float reach = mix(.12,.34,amt);
 float edge = exp(-pow(max(1.-p.x+wob,0.)/reach,1.5)*2.2)*(.35+.65*smoothstep(-.2,.55,p.y)*(1.-smoothstep(.75,1.25,p.y)));
 float corner = blob(p,vec2(-.04,1.02),vec2(.5,.34)*mix(.7,1.25,amt))*.85;
 float streak = blob(p,vec2(.72+wob,.0),vec2(.07,.55))*smoothstep(.45,1.,amt)*.6;
 vec3 red = vec3(.95,.2,.05), orange = vec3(1.,.52,.14), warm = vec3(1.,.82,.5);
 vec3 c = mix(red,orange,edge)*edge + warm*pow(edge,4.)*.45 + mix(red,orange,corner*.7)*corner + orange*streak;
 return c*amt; }

vec3 paper(vec2 p, float px){ float n = noise(p*260.,7u)*clamp(px/260.,0.,1.)*.006+noise(p*70.,8u)*.004; return vec3(.957,.945,.914)+n; }

void main(){
 vec2 p = vec2(gl_FragCoord.x, u_flip>.5 ? u_out.y-gl_FragCoord.y : gl_FragCoord.y)+u_tile;
 vec2 uv = (p-u_photo.xy)/u_photo.zw; float px = max(u_photo.z,u_photo.w); vec2 q = (p-u_photo.xy)/px;
 bool inside = all(greaterThanEqual(uv,vec2(0.)))&&all(lessThan(uv,vec2(1.)));
 if(!inside){ if(u_original==1){ o = vec4(.047,.078,.063,1.); return; }
  vec3 b = paper(q,px); float shortSide = min(u_photo.z,u_photo.w);
  if(u_frame==1){ vec2 d = max(max(u_photo.xy-p,p-u_photo.xy-u_photo.zw),0.); b *= 1.-.10*exp(-length(d)/(shortSide*.004)); }
  o = vec4(b,1.); return; }
 vec4 s = texture(u_src,(uv-u_region.xy)/u_region.zw); vec3 src = mix(vec3(1.),s.rgb,s.a);
 if(u_original==1){ o = vec4(src,1.); return; }

 vec3 lin = pow(src,vec3(2.2)); float aspect = u_photo.z/u_photo.w;
 vec2 c0 = (uv-.5)*vec2(min(aspect,1.),min(1./aspect,1.))/ .5; float r = length(mix(uv*2.-1.,c0,.35));
 float fl = exp(-pow(length((uv-vec2(.5,.46))*vec2(1.7,1.55)),2.)*1.6);
 lin *= mix(1.,mix(.5,1.42,fl),u_flash);
 lin *= u_balance*exp2(u_exposure);
 vec3 gl = texture(u_glow,uv).rgb*u_glowTint*u_glowAmt;
 lin = lin+gl*(1.-clamp(lin,0.,1.)*.85);
 vec3 c = pow(lin,vec3(1./2.2)); c = mix(c,.86+.14*tanh((c-.86)/.14),step(.86,c));

 vec3 h = toHsv(src); float hue = h.x*360.; hue = hue>180.?hue-360.:hue;
 float skin = smoothstep(-8.,6.,hue)*(1.-smoothstep(38.,54.,hue))*smoothstep(.1,.22,h.y)*(1.-smoothstep(.72,.9,h.y))*smoothstep(.12,.3,h.z);
 if(u_mono==1){ c = vec3(dot(c,u_monoMix)); c = curve(c); } else c = grade(c,1.-skin*u_skin);

 float f = u_fade; c = c*(1.-f*1.12)+f*(u_mono==1?vec3(.98,.97,.95):vec3(.97,1.,.96));
 c *= 1.-u_vignette*smoothstep(.45,1.5,r);
 vec3 lk = leak(uv,aspect,u_leaks); if(u_mono==1) lk = vec3(luma(lk)*1.15); c = 1.-(1.-clamp(c,0.,1.))*(1.-clamp(lk,0.,1.));

 vec2 st = (uv-u_stampRect.xy)/u_stampRect.zw;
 if(u_stampRect.z>0.&&all(greaterThan(st,vec2(0.)))&&all(lessThan(st,vec2(1.)))){ vec2 m = texture(u_stamp,st).rg;
  c = mix(c,vec3(.86,.2,.0),clamp(m.g*.8,0.,.75)); c = mix(c,vec3(1.,.49,.14),smoothstep(.2,.8,m.r)); c += vec3(.25,.16,.06)*smoothstep(.75,1.,m.r*m.g*1.5)*.5; }

 float l = clamp(luma(c),0.,1.); float amp = u_grain*u_grainFilm.x*(.42+2.1*l*(1.-l));
 vec3 g = vec3(grain(q,px,11u)); if(u_grainFilm.z>0.&&u_grain>0.) g = mix(g,vec3(grain(q,px,21u),g.x,grain(q,px,31u)),u_grainFilm.z);
 c += g*amp;
 c += (hash(ivec2(p),5u)-.5)/255.;
 o = vec4(clamp(c,0.,1.),1.); }`
