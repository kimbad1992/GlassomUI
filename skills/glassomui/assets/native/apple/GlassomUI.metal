#include <metal_stdlib>
#include <SwiftUI/SwiftUI_Metal.h>
using namespace metal;

// GlassomUI 4.3.0 Metal Optical Engine for SwiftUI (iOS 17+ / macOS 14+).
// Apply to the current, opaque background layer before adding foreground labels.
namespace xg {
    inline float sat(float x){return clamp(x,0.f,1.f);}
    inline float gauss(float x){return exp(-x*x);}
    inline float peak(float x){float k=max(0.f,1.f-x*x);return k*k;}
    inline float smoothLine(float v, float w, float ds){return gauss(v/max(.62f/max(1.f,ds),w));}
    inline float cov(float sd, float ds){return 1.f-smoothstep(-.76f,.76f,sd*max(1.f,ds));}
    inline float boxDist(float2 a, float2 h, float r){
        float2 e=abs(a)-h+r;
        return length(max(e,0.f))+min(0.f,max(e.x,e.y))-r;
    }
    inline float railAt(float2 p, float startX, float endX, float cy, float rad, float ds){
        return cov(length(float2(p.x-clamp(p.x,startX,endX),p.y-cy))-rad,ds);
    }
    inline float4 sampleAt(SwiftUI::Layer layer, float4 bounds, float2 p){
        return float4(layer.sample(clamp(p,bounds.xy+.5f,bounds.xy+bounds.zw-.5f)));
    }
    inline float3 diffuse(SwiftUI::Layer layer, float4 bounds, float2 q, float sigma){
        float2 x=float2(sigma*1.414214f,0.f),y=x.yx;
        float3 rgb=4.f*sampleAt(layer,bounds,q).rgb;
        rgb+=2.f*(sampleAt(layer,bounds,q+x).rgb+sampleAt(layer,bounds,q-x).rgb+
                  sampleAt(layer,bounds,q+y).rgb+sampleAt(layer,bounds,q-y).rgb);
        rgb+=sampleAt(layer,bounds,q+x+y).rgb+sampleAt(layer,bounds,q+x-y).rgb+
             sampleAt(layer,bounds,q-x+y).rgb+sampleAt(layer,bounds,q-x-y).rgb;
        return rgb/16.f;
    }
    // 2-ring silky 9.5pt frosted pass for Layer 2 overlapping sheets & nested glass controls.
    inline float3 frostedBlur(SwiftUI::Layer layer, float4 bounds, float2 q){
        float3 inner=diffuse(layer,bounds,q,3.2f);
        float3 outer=diffuse(layer,bounds,q,7.4f);
        return mix(inner,outer,0.58f);
    }
    inline float meniscusOffset(float f, float bevel, float lip, float pExp, float capRatio) {
        if (f <= 0.0f) return 0.0f;
        float s = pow(f, pExp) * 0.90f;
        float c = sqrt(max(0.0f, 1.0f - s * s));
        float st = s / 1.50f, ct = sqrt(max(0.0f, 1.0f - st * st));
        float bend = (s * ct - c * st) / max(0.001f, c * ct + s * st);
        float raw = 1.947368f * bevel * lip * (0.48f + 0.52f * c) * bend;
        float cap = max(0.5f, capRatio * bevel);
        return raw * cap * rsqrt(raw * raw + cap * cap);
    }
    // Full-body 4-shape differentiated liquid-glass surfaces: Card, Squircle, Capsule, Circle.
    inline float4 prismRay(float2 a, float2 h, float2 n, float d, float r, float2 eye) {
        float halfShort=min(h.x,h.y);
        float ratio=r/max(0.5f,halfShort);
        float aspect=abs(h.x-h.y)/max(0.5f,halfShort);
        float slab=1.0f-smoothstep(0.36f,0.82f,ratio);
        float disk=smoothstep(0.80f,0.99f,ratio)*(1.0f-smoothstep(0.02f,0.78f,aspect));
        float squircle=smoothstep(0.30f,0.62f,ratio)*(1.0f-smoothstep(0.78f,0.96f,ratio))*(1.0f-smoothstep(0.08f,0.65f,aspect));
        float2 v=clamp(a/h,float2(-1.0f),float2(1.0f));
        float4 path=float4(0.0f);
        if(slab<1.0f){
            bool horiz=h.x>=h.y;
            float2 longAxis=horiz?float2(1.0f,0.0f):float2(0.0f,1.0f);
            float2 shortAxis=horiz?float2(0.0f,1.0f):float2(1.0f,0.0f);
            float endCap=pow(abs(dot(n,longAxis)),1.5f);
            float bFlank=max(0.5f,min(0.95f*r,50.0f));
            float bEnd=max(0.5f,min(r,54.0f));
            float bevel=mix(bFlank,bEnd,endCap);
            float f=clamp(1.0f-d/bevel,0.0f,1.0f);
            float off=meniscusOffset(f,bevel,mix(1.38f,1.28f,endCap),mix(1.38f,1.34f,endCap),mix(0.54f,0.48f,endCap));
            float sCoord=dot(a,shortAxis),sNorm=abs(dot(v,shortAxis));
            float2 barrel=shortAxis*(sCoord*0.115f*(1.0f-0.34f*sNorm)*(1.0f-0.55f*endCap));
            float2 tangent=float2(-n.y,n.x);
            float z=dot(v,tangent);
            float endCore=smoothstep(0.05f,0.95f,endCap);
            float2 capPull=a*(0.065f*endCore*f*(1.0f-0.45f*f));
            float turn=smoothstep(0.0f,1.0f,0.88f*endCap+0.52f*z*z);
            path=float4(n*off+barrel+capPull,max(f,0.28f*sNorm*(1.0f-endCap)),turn);
            if(disk>0.0f){
                float radNorm=clamp(length(a)/max(1.0f,r),0.0f,1.0f);
                float qb=max(0.5f,min(r,56.0f));
                float q=clamp(1.0f-d/qb,0.0f,1.0f);
                float domePull=0.24f*min(r,72.0f)*radNorm*(1.0f-0.28f*radNorm*radNorm);
                float size=-(domePull+meniscusOffset(q,qb,1.68f,1.32f,0.72f));
                float sweep=0.04f*dot(tangent,eye)*q;
                float2 sphere=(n+tangent*sweep)*(size*rsqrt(1.0f+sweep*sweep));
                path=mix(path,float4(sphere,max(q,0.44f*radNorm),1.0f),disk);
            }
        }
        if(slab>0.0f){
            float2 e=max(float2(0.0f),h-abs(a));
            float R=mix(clamp(0.62f*r+22.0f,26.0f,48.0f),min(56.0f,0.88f*r+12.0f),squircle);
            float2 axis=max(float2(0.5f),min(h*0.94f,float2(R)));
            float2 u=1.0f-e/axis;
            float2 rim=0.5f*(u+sqrt(u*u+0.028f));
            float len=length(rim);
            float2 m=sign(a)*smoothstep(float2(0.0f),float2(0.15f),abs(v))*rim/max(0.0001f,len);
            float corner=2.0f*abs(m.x*m.y);
            float face=mix(min(e.x,e.y),d,smoothstep(0.0f,1.0f,corner));
            float dist=mix(face,max(0.0f,(1.0f-len)*R),0.46f*(1.0f-smoothstep(0.55f,1.05f,len)));
            float bEdge=clamp(0.72f*r+22.0f,28.0f,46.0f);
            float bCorner=clamp(0.96f*r+26.0f,38.0f,56.0f);
            float bevel=max(0.5f,mix(mix(bEdge,bCorner,smoothstep(0.0f,0.85f,corner)),min(0.90f*r,50.0f),squircle));
            float f=clamp(1.0f-dist/bevel,0.0f,1.0f);
            float lip=mix(mix(0.95f,1.30f,corner),1.34f,squircle);
            float pExp=mix(mix(1.44f,1.34f,corner),1.32f,squircle);
            float capR=mix(mix(0.38f,0.48f,corner),0.54f,squircle);
            float off=meniscusOffset(f,bevel,lip,pExp,capR);
            float cDome=max(0.0f,1.0f-dot(v,v));
            float2 cushion=-a*(0.085f*squircle*cDome);
            float slabTurn=clamp(corner*0.92f+0.32f*squircle+0.14f*abs(v.x)*(1.0f-abs(v.y)),0.0f,1.0f);
            path=mix(path,float4(m*off+cushion,max(f,0.32f*squircle*cDome),slabTurn),slab);
        }
        return path;
    }
    inline float2 contourAt(float2 a, float2 core, float r, float2 stepVec) {
        float2 q=a+stepVec;
        float2 c=clamp(q,-core,core);
        float2 v=q-c;
        float l=length(v);
        return l>0.001f?c+v*(r/l):q;
    }
    inline float rimEnergy(float3 c, float3 ref) {
        const float3 LUMA=float3(0.224f,0.693f,0.083f);
        float satv=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
        float3 df=abs(c-ref);
        return satv*0.85f+dot(c,LUMA)*0.72f+max(df.r,max(df.g,df.b))*1.65f;
    }
    inline float3 spectrum(float3 center, float3 red, float3 blue) {
        const float3 LUMA=float3(0.224f,0.693f,0.083f);
        float3 dr=red-center,db=blue-center;
        float2 d=float2(dot(dr,LUMA),dot(db,LUMA));
        float3 diff=clamp(float3(dr.r,0.0f,db.b)*0.74f+float3(d.x,0.0f,d.y)*0.53f,float3(-0.48f),float3(0.48f));
        float3 chroma=max(abs(dr-d.x),abs(db-d.y));
        float bound=mix(0.205f,0.96f,smoothstep(0.024f,0.069f,max(chroma.x,max(chroma.y,chroma.z))));
        float span=abs(diff.r-diff.b);
        return diff*(bound/max(span,bound))*smoothstep(0.004f,0.087f,max(abs(d.x),abs(d.y)));
    }
    // The Eclipse track at pt. A plain function, because Metal 3.1 (iOS 17, macOS 14) has no lambdas.
    inline float3 switchTrack(SwiftUI::Layer layer, float4 bounds, float4 switchRect, float2 pt, float2 center, float2 trH,
                              float t, float4 accentCol, float darkMode, float displayScale){
        float2 a=pt-center;
        float r=trH.y;
        float2 e=a-clamp(a,-trH+r,trH-r);
        float len=length(e);
        float2 n=e/max(0.001f,len);
        float sd=len+min(max(abs(a.x)-trH.x+r,abs(a.y)-trH.y+r),0.0f)-r;
        float d=max(0.0f,-sd);
        float f=sat(1.0f-d/r);
        float2 q=pt-n*meniscusOffset(f,r,1.25f,1.38f,0.52f);
        float3 bg=sampleAt(layer,bounds,switchRect.xy+q).rgb;
        float3 offTint=mix(float3(0.56f,0.64f,0.75f),float3(0.26f,0.35f,0.49f),darkMode);
        float3 trackCol=mix(offTint,accentCol.rgb,sat(t));
        float3 c=mix(bg,trackCol,mix(0.28f,0.62f,sat(t)));
        c+=mix(0.04f,0.02f,darkMode)*max(0.0f,-a.y/r);
        float line=smoothLine(d-0.50f,0.46f,displayScale);
        float flare=pow(sat(abs(dot(n,float2(0.56f,0.83f)))),4.5f);
        return mix(c,float3(1.0f),clamp(line*(0.24f+0.52f*flare),0.0f,0.90f));
    }

    // ── Dew ──
    // Flat in the middle, folded only near the edge. Every constant is a fit to the glass of the iOS 27.2
    // simulator (references/optics.md): `.clear` at mist 0, `.regular` at mist 1.
    constant float3 DEW_LUMA=float3(0.2126f,0.7152f,0.0722f);
    // Equal-weight Gaussian taps with unit deviation.
    constant float2 DEW_NEAR[12]={
        {0.242f,0.055f},{-0.526f,-0.112f},{0.513f,-0.616f},{-0.029f,0.697f},
        {-0.635f,-0.878f},{1.150f,0.014f},{-1.055f,0.581f},{0.329f,-1.501f},
        {0.821f,1.229f},{-1.743f,-0.672f},{1.933f,-0.990f},{-1.000f,2.194f}};
    constant float2 DEW_FAR[32]={
        {0.089f,0.152f},{-0.337f,0.044f},{0.232f,-0.272f},{-0.062f,0.542f},
        {-0.379f,-0.419f},{0.541f,0.118f},{-0.570f,0.441f},{0.112f,-0.728f},
        {0.333f,0.756f},{-0.806f,-0.240f},{0.733f,-0.368f},{-0.389f,0.957f},
        {-0.364f,-0.966f},{0.845f,0.549f},{-1.057f,0.329f},{0.554f,-1.000f},
        {0.154f,1.294f},{-0.993f,-0.789f},{1.211f,-0.085f},{-0.932f,1.102f},
        {-0.035f,-1.492f},{0.919f,1.207f},{-1.526f,-0.122f},{1.199f,-1.017f},
        {-0.332f,1.815f},{-0.951f,-1.577f},{1.690f,0.558f},{-1.727f,0.994f},
        {0.658f,-2.069f},{0.774f,2.256f},{-2.180f,-1.096f},{2.595f,-0.874f}};

    struct Dew {
        float sd,d,up;        // signed distance, depth inside the outline, n.y squared
        float2 n;             // outward, toward the nearest side. Only the round corners turn
        float shift,squeeze;  // how far inward the backdrop is read, and how much of it one point covers
        float big,thick;      // tone, and depth, of a pane whose shorter side is over 60pt
        float deep;           // where that reading lies: 0 on the outline, 1 in the middle of the pane
    };
    // `depth` is 1 for clear glass, 0.75 for regular glass and 0.55 for a thumb.
    inline Dew dewAt(float2 a, float2 h, float r, float depth){
        Dew g;
        float2 q=abs(a)-h+r,e=max(q,0.f);
        float len=length(e),side=2.f*min(h.x,h.y);
        g.sd=len+min(max(q.x,q.y),0.f)-r;
        g.d=max(0.f,-g.sd);
        g.n=(q.x>0.f&&q.y>0.f?e/len:q.x>q.y?float2(1.f,0.f):float2(0.f,1.f))*select(float2(1.f),float2(-1.f),a<0.f);
        g.up=g.n.y*g.n.y;
        // The section of a circle. The backdrop folds back on itself on purpose.
        float k=side*depth,H=max(.001f,min(20.f,.36f*k)),A=min(60.f,.65f*k);
        float t=max(0.f,1.f-g.d/H),root=sqrt(max(0.f,1.f-t*t));
        g.shift=A*(1.f-root);
        g.squeeze=abs(1.f-A/H*t/max(root,.06f));
        g.big=smoothstep(60.f,106.f,side);
        g.thick=sat((side-60.f)/90.f);
        g.deep=sat(-2.f*boxDist(a-g.n*g.shift,h,r)/max(side,.001f));
        return g;
    }
    // Regular glass is two layers. The near one bends. It is sharp on small panes and softens as they grow. The
    // far one is a wide blur that stays in place. Clear glass is the near layer alone, slightly blurred.
    // Either way a reading from the middle of the pane is softer than one from near the outline.
    inline float dewNearSigma(Dew g, float mist, float frost){
        float clear=1.44f*sqrt(max(.69f,.59f+.36f*g.deep));
        float regular=7.f*max(sat(1.05f*g.thick-.05f),sat(frost))*(.8f+.2f*g.deep);
        return mix(clear,regular,mist);
    }
    // Where the two differ, night glass shows the darker one and day glass the lighter one, channel by channel.
    // Detail stays visible without ever turning against the labels.
    inline float3 dewLayers(float3 near, float3 far, float mist, float night){
        float3 d=near-far;
        float3 w=night>.5f?select(float3(.06f),float3(.49f),d<0.f):select(float3(.48f),float3(.06f),d<0.f);
        return mix(near,far+w*d,mist);
    }
    // Only the luminance follows the curve. It alone keeps labels readable, so nothing is laid under them.
    inline float3 dewTone(float3 c, Dew g, float mist, float night){
        float l=dot(c,DEW_LUMA);
        float3 hue=c-l;
        float3 clear=.1255f+.957f*(l+1.11f*hue);
        float dark=.1255f+l*(mix(1.f,.984f,g.big)-mix(.40f,.635f,g.big)*l);
        float lit=mix(.5216f+.47f*l,.5294f+l*(.53f-.063f*l),g.big);
        // The thickest panes deepen a little more: darker shades by night, lighter middle tones by day.
        float rest=1.f-l;
        dark-=.17f*g.thick*l*rest*rest*rest;
        lit+=.07f*g.thick*l*rest;
        float3 regular=night>.5f?dark+(mix(1.32f,1.42f,g.big)-mix(.45f,.87f,g.big)*l)*hue:lit+.95f*hue;
        return clamp(mix(clear,regular,mist),0.f,1.f);
    }
    // Light from above and below: a line on the edge and a glow that fades inward. It takes the backdrop's hue,
    // and holds back where the glass is already bright. `soft` is the strength of the glow.
    inline float3 dewLight(float3 glass, float3 c, Dew g, float mist, float night, float soft){
        float up4=g.up*g.up*g.up*g.up;
        float line=.326f*max(0.f,1.f-g.d/1.2f)*(.58f*(1.f-pow(1.f-g.up,2.7f))+.42f*up4*up4*g.up);
        float glow=.1165f*soft*exp(-g.d/2.2f)*up4;
        float l=dot(c,DEW_LUMA),t=dot(glass,DEW_LUMA);
        float3 clear=min(1.f+1.08f*(l+1.4f*(c-l)),4.26f*(1.f-glass));
        float3 regular=(mix(.636f,.575f,g.thick)-.39f*t)*(1.f+mix(2.1f,1.6f,night)*(glass-t));
        return (line+glow)*mix(clear,regular,mist);
    }
    inline float3 dewBody(float3 c, Dew g, float mist, float solid, float night, float4 tint){
        // Regular glass is a shade darker along its edge.
        float3 glass=dewTone(c,g,mist,night)-mist*mix(.014f,.009f,night)*exp(-g.d*g.d/121.f);
        float t=dot(glass,DEW_LUMA);
        glass=mix(glass,mix(float3(.955f,.960f,.975f),float3(.105f,.110f,.125f),night),solid);
        glass=mix(glass,tint.rgb*mix(.60f+.405f*t,.985f+.115f*t,night),tint.a);
        return clamp(glass+dewLight(glass,c,g,mist,night,1.f)*(1.f-.7f*solid),0.f,1.f);
    }
    // The factor that remains of the backdrop just outside: a shadow under thick panes, and a .83pt line that
    // burns the backdrop into itself. The line is strong over dark scenery, faint over white, and leaves the top
    // and bottom to the light, except on light regular glass.
    inline float3 dewAround(float3 c, Dew g, float2 a, float2 h, float r, float mist, float night){
        float3 keep=float3(1.f);
        float amount=mist*(.012f+.166f*g.thick)*mix(.66f,1.f,night);
        if(amount>0.f){
            float sigma=2.3f+14.2f*g.thick;
            float s=boxDist(a-float2(0.f,4.8f+3.5f*g.thick),h,min(min(h.x,h.y),r+sigma))/sigma;
            keep-=amount/(1.f+exp(1.7f*s));
        }
        float line=sat(1.125f-1.35f*max(0.f,g.sd));
        if(line>0.f){
            float side=1.f-g.up,ring=mix(1.10f*side-.035f,.36f+.72f*side,mist*(1.f-night));
            float3 burn=.667f*c;
            if(night>.5f&&mist>0.f){
                float3 deep=max(0.f,dewTone(c,g,1.f,night)-.1255f);
                burn=mix(burn,min(1.f,.95f*deep*deep/max(c,.004f)),mist);
            }
            keep*=1.f-line*sat(ring)*(1.f-burn);
        }
        return keep;
    }
    // The share of a pixel inside the outline. A slanted edge crosses it over a longer way.
    inline float dewCover(Dew g, float ds){return sat(.5f-g.sd*max(1.f,ds)/(abs(g.n.x)+abs(g.n.y)));}
    // One texture holds the backdrop at five blur levels. See GlassomScene.swift.
    inline float3 dewLevel(texture2d<half> atlas, device const float *slots, int level, float2 uv){
        constexpr sampler s(filter::linear,address::clamp_to_edge);
        float4 slot=float4(slots[4*level],slots[4*level+1],slots[4*level+2],slots[4*level+3]);
        float2 half_=.5f/float2(atlas.get_width(),atlas.get_height());
        return float3(atlas.sample(s,clamp(slot.xy+uv*slot.zw,slot.xy+half_,slot.xy+slot.zw-half_)).rgb);
    }
}

[[ stitchable ]] half4 glassomUI(float2 position, SwiftUI::Layer layer, float4 bounds,
                                  float4 paneRect, float corner, float veil, float role, float contrast,
                                  float displayScale, float frostLevel, float4 tintRgba, float darkMode){
    using namespace xg;
    const float2 p=position-paneRect.xy;
    const float2 size=paneRect.zw;
    const half4 original=layer.sample(position);
    const float aa=max(.15f,.86f/max(1.f,displayScale));
    float2 halfSize=size*0.5f;
    float r=min(min(halfSize.x,halfSize.y),corner);
    float2 a=p-halfSize;
    float2 edge=a-clamp(a,-halfSize+r,halfSize-r);
    float len=length(edge);
    float2 n=edge/max(len,0.001f);
    float sd=len+min(max(abs(a.x)-halfSize.x+r,abs(a.y)-halfSize.y+r),0.0f)-r;
    float d=max(0.0f,-sd);
    if(sd>=aa)return original;
    float coverage=1.0f-smoothstep(-aa,aa,sd);
    bool selection=role>=0.5f && role<1.5f;
    bool knob=role>=1.5f && role<2.5f;
    bool nested=selection||knob;
    float2 eye=nested?float2(0.0f):(2.0f*(paneRect.xy-bounds.xy)+paneRect.zw)/max(bounds.zw,float2(1.0f))-1.0f;
    eye*=rsqrt(1.0f+dot(eye,eye));
    float angle=dot(eye,float2(0.32f,-0.18f));
    float2 baseDir=float2(0.56f-0.83f*angle,0.83f+0.56f*angle)*rsqrt(1.0f+angle*angle);
    float2 paneCenter=(paneRect.xy-bounds.xy)+paneRect.zw*0.5f;
    float drift=0.42f*sin(paneCenter.x*0.0065f+paneCenter.y*0.0042f)+0.24f*cos(paneCenter.x*0.0031f-paneCenter.y*0.0079f);
    float cd=cos(drift),sd_=sin(drift);
    float2 lightDir=nested?baseDir:float2(baseDir.x*cd-baseDir.y*sd_,baseDir.x*sd_+baseDir.y*cd);
    float power=contrast>0.5f?0.0f:1.0f-veil*veil;
    float2 tangent=float2(-n.y,n.x);
    float along=dot(a/halfSize,tangent);
    const float3 LUMA=float3(0.224f,0.693f,0.083f);
    float3 rgb;
    if(!nested){
        float4 optic=prismRay(a,halfSize,n,d,r,eye);
        float2 ray=optic.xy;
        float2 q=p-ray;
        float slope=optic.z,turn=optic.w;
        float halfShort=min(halfSize.x,halfSize.y);
        float compactScale=smoothstep(16.0f,56.0f,halfShort);
        float rimScale=mix(0.30f,1.0f,compactScale);
        float smallGlow=mix(0.24f,1.0f,compactScale);
        float slab=1.0f-smoothstep(0.36f,0.82f,r/max(0.5f,halfShort));
        float depth=mix(min(34.0f,0.92f*r),clamp(0.65f*r+14.0f,18.0f,36.0f),slab);
        float frost=smoothstep(0.22f,1.0f,veil)*0.56f*smoothstep(0.16f,max(0.5f,depth),d);
        float3 mid=sampleAt(layer,bounds,paneRect.xy+q).rgb;
        float3 scene=frost>0.001f?mix(mid,diffuse(layer,bounds,paneRect.xy+q,2.35f),frost):mid;
        float fLvl=sat(frostLevel);
        if(fLvl>0.001f){
            float innerMask=mix(0.32f,0.94f,smoothstep(1.2f,11.0f,d));
            scene=mix(scene,frostedBlur(layer,bounds,paneRect.xy+q),clamp(fLvl*innerMask,0.0f,0.94f));
        }
        float finish=0.0f,bgBright=0.0f,sceneHot=0.0f,focus=0.0f,pastelGuard=1.0f;
        float2 localLightDir=lightDir;
        float3 rimTint=float3(1.0f),light=float3(0.0f);
        if(d<24.0f){
            float rLen=length(ray);
            float2 rn=rLen>0.001f?ray/rLen:n;
            float2 outN=dot(rn,n)<0.0f?-rn:rn;
            float2 tang=float2(-outN.y,outN.x);
            float wrapCurve=smoothstep(0.06f,0.85f,turn);
            float rC=max(18.0f,r);
            float2 core=max(float2(0.0f),halfSize-r);
            float probeR=clamp(0.42f*r+8.0f,10.0f,34.0f);
            float arc1=clamp((0.38f+0.42f*wrapCurve)*rC,18.0f,44.0f);
            float arc2=clamp((0.85f+0.85f*wrapCurve)*rC,42.0f,158.0f);
            float drop1=min(rC*0.30f,wrapCurve*arc1*0.22f);
            float drop2=min(rC*0.46f,wrapCurve*arc2*0.30f);
            float2 ctr=paneRect.xy+halfSize;
            float3 envOut=sampleAt(layer,bounds,paneRect.xy+p+outN*probeR).rgb;
            float3 envL1=sampleAt(layer,bounds,ctr+contourAt(a,core,r,tang*arc1+outN*(3.0f-drop1))).rgb;
            float3 envR1=sampleAt(layer,bounds,ctr+contourAt(a,core,r,-tang*arc1+outN*(3.0f-drop1))).rgb;
            float3 envL2=sampleAt(layer,bounds,ctr+contourAt(a,core,r,tang*arc2+outN*(3.0f-drop2))).rgb;
            float3 envR2=sampleAt(layer,bounds,ctr+contourAt(a,core,r,-tang*arc2+outN*(3.0f-drop2))).rgb;
            float eL1=rimEnergy(envL1,mid),eL2=rimEnergy(envL2,mid);
            float eR1=rimEnergy(envR1,mid),eR2=rimEnergy(envR2,mid);
            float wL1=eL1*eL1*eL1,wL2=eL2*eL2*eL2,wR1=eR1*eR1*eR1,wR2=eR2*eR2*eR2;
            float3 envL=mix(envL1,envL2,(wL2+0.001f)/(wL1+wL2+0.002f));
            float3 envR=mix(envR1,envR2,(wR2+0.001f)/(wR1+wR2+0.002f));
            float lMid=dot(mid,LUMA),lOut=dot(envOut,LUMA),lL=dot(envL,LUMA),lR=dot(envR,LUMA);
            float peakLum=max(lOut,max(lL,lR));
            float lumRange=max(abs(lOut-lMid),abs(lL-lR)*0.92f);
            bgBright=smoothstep(0.20f,0.86f,peakLum);
            float2 gradLight=outN*(lOut-lMid)*1.6f+tang*(lL-lR)*1.5f;
            float gradMag=length(gradLight);
            localLightDir=normalize(lightDir*0.36f+gradLight*2.3f);
            float lightAlign=pow(clamp(abs(dot(outN,localLightDir)),0.0f,1.0f),2.0f);
            sceneHot=clamp(bgBright*(0.46f+0.54f*lightAlign)+smoothstep(0.03f,0.30f,gradMag)*0.48f,0.0f,1.0f);
            float sOut=rimEnergy(envOut,mid),sL=rimEnergy(envL,mid),sR=rimEnergy(envR,mid);
            float pL=sL*sL*sL,pR=sR*sR*sR;
            float3 sideCol=mix(envR,envL,(pL+0.001f)/(pL+pR+0.002f));
            float waveW=clamp(0.52f+0.40f*wrapCurve+0.34f*(max(sL,sR)-sOut),0.38f,0.96f);
            float3 rimCol=mix(envOut,sideCol,waveW);
            float rimLum=dot(rimCol,LUMA);
            rimTint=clamp(mix(float3(rimLum),rimCol,1.62f),0.0f,1.0f);
            float3 rimDelta=abs(rimTint-mid);
            float chromaContrast=max(rimDelta.r,max(rimDelta.g,rimDelta.b));
            focus=smoothstep(0.014f,0.22f,max(lumRange,chromaContrast*0.98f));
            pastelGuard=1.0f-smoothstep(0.64f,0.94f,lMid)*0.72f;
            if(power>0.0f){
                float shapeDisp=mix(0.46f+0.52f*turn,0.98f,1.0f-slab);
                float dispReach=mix(11.0f,22.0f,clamp(0.35f+0.45f*turn+0.25f*sceneHot,0.0f,1.0f))*mix(0.48f,1.0f,compactScale);
                if(d<dispReach){
                    float span=min(3.2f,rLen*0.10f+0.26f*slope)*(0.78f+0.38f*sceneHot);
                    float skew=dot(a/halfSize,tang);
                    float2 offset=(rn+0.28f*skew*tang)*span;
                    float3 disp=spectrum(mid,sampleAt(layer,bounds,paneRect.xy+q+offset*0.88f).rgb,sampleAt(layer,bounds,paneRect.xy+q-offset*1.08f).rgb);
                    float shoulder=(1.0f-smoothstep(0.35f,dispReach,d))*smoothstep(0.02f,0.24f,slope);
                    scene+=disp*power*0.52f*shoulder*shapeDisp*(0.74f+0.50f*focus)*(1.0f-0.35f*fLvl);
                }
                float maxLipW=mix(6.0f,22.0f,compactScale);
                float lipFadeW=1.0f-smoothstep(maxLipW*0.45f,maxLipW,d);
                float tubeW=(3.8f+3.8f*wrapCurve+2.0f*sceneHot)*rimScale;
                float rimBand=exp(-d/max(1.2f,tubeW))*lipFadeW;
                float wrapAmt=power*rimBand*focus*pastelGuard*smallGlow*(0.38f+0.44f*wrapCurve)*(0.58f+0.42f*sceneHot)*(1.0f-veil*0.45f);
                scene=mix(scene,rimTint,wrapAmt);
                light=power*rimTint*peak((d-1.4f*rimScale)/max(1.8f,tubeW))*smallGlow*(0.15f+0.32f*sceneHot)*(0.42f+0.58f*focus)*(0.68f+0.42f*turn)*pastelGuard;
                finish=power*focus*smallGlow*(0.20f+0.32f*sceneHot+0.20f*turn);
            }
        }
        float3 veilCol=darkMode>0.5f?mix(float3(0.984f,0.984f,0.996f),float3(0.11f,0.17f,0.29f),fLvl*0.72f):float3(0.980f,0.988f,1.0f);
        rgb=mix(scene,veilCol,veil)+light;
        if(tintRgba.a>0.001f){
            float bgLuma=dot(scene,LUMA);
            float3 optTint=tintRgba.rgb*(0.82f+0.42f*bgLuma)+scene*0.20f;
            rgb=mix(rgb,clamp(optTint,0.0f,1.0f),tintRgba.a);
            rgb=mix(rgb,clamp(tintRgba.rgb*1.45f+float3(0.24f),0.0f,1.0f),exp(-d/5.5f)*0.24f);
        }
        if(d<22.0f){
            float pixel=1.0f/max(1.0f,displayScale);
            float specBroad=pow(clamp(abs(dot(n,localLightDir)+along*0.22f),0.0f,1.0f),5.5f);
            float specPin=pow(clamp(abs(dot(n,localLightDir)+along*0.18f),0.0f,1.0f),20.0f);
            float cushionW=mix(2.2f,5.6f,clamp(0.25f+0.45f*turn+0.30f*sceneHot,0.0f,1.0f))*mix(0.30f,1.0f,compactScale);
            float lipFade=1.0f-smoothstep(mix(2.2f,7.0f,compactScale),mix(5.5f,16.0f,compactScale),d);
            float innerGlow=exp(-d/max(1.0f,cushionW))*lipFade;
            float contact=(d-1.35f)/max(0.62f*pixel,0.88f);
            float line=(d-0.56f)/max(0.50f*pixel,0.52f);
            float linePeak=exp(-line*line);
            float shadeCut=(0.035f+0.065f*max(0.0f,n.y))*mix(1.42f,1.0f,compactScale)*(1.0f-0.55f*sceneHot*compactScale)*exp(-contact*contact);
            rgb*=1.0f-shadeCut;
            float tintRimBoost=tintRgba.a>0.001f?0.30f:0.0f;
            float brightLine=bgBright*mix(0.45f+0.55f*pastelGuard,1.0f,compactScale);
            float hairline=linePeak*clamp(0.14f+tintRimBoost+0.14f*max(0.0f,-n.y)+0.42f*brightLine+0.50f*specBroad*(0.32f+0.68f*sceneHot)+0.38f*specPin*(0.38f+0.62f*bgBright)+finish,0.0f,0.98f);
            float cushion=innerGlow*pastelGuard*mix(0.28f,1.0f,compactScale)*(0.022f+0.13f*sceneHot*(0.42f+0.58f*turn)+0.08f*specBroad*(0.28f+0.72f*bgBright));
            float3 specColor=tintRgba.a>0.001f
                ? mix(float3(1.0f),clamp(tintRgba.rgb*1.45f+0.35f,0.0f,1.0f),0.35f)
                : mix(float3(1.0f),clamp(rimTint*1.18f+0.14f,0.0f,1.0f),0.66f*power*focus);
            rgb=mix(rgb,specColor,clamp(hairline+cushion,0.0f,0.96f));
            rgb+=specColor*(specPin*linePeak*(0.24f+0.36f*sceneHot)*mix(0.65f,1.0f,compactScale)*(1.0f-veil*0.32f));
        }
    }else{
        // Exact Prism selection() / knob() crystal lens (clear bevel rim + luminous center, ZERO shell!)
        float bevel=min(0.80f*r,selection?16.0f:24.0f);
        float f=sat(1.0f-d/max(0.5f,bevel));
        float2 v=knob ? a*float2(0.24f,0.44f)*peak(len/max(r,0.001f)) : (n*meniscusOffset(f,bevel,1.0f,1.75f,0.58f)+a*0.13f);
        float2 q=clamp(p-v,float2(0.5f),max(float2(0.5f),size-0.5f));
        float3 light=sampleAt(layer,bounds,paneRect.xy+q).rgb;
        float facet=peak((d-1.44f)/5.55f);
        if(facet>0.001f&&power>0.0f){
            float2 shift=v*min(0.17f,2.6f/max(0.001f,length(v)));
            light+=spectrum(light,sampleAt(layer,bounds,paneRect.xy+q+shift).rgb,sampleAt(layer,bounds,paneRect.xy+q-shift).rgb)*power*facet*0.92f;
        }
        float norm=smoothstep(0.2f,8.0f,d);
        float3 tint=mix(float3(0.976f,0.990f,1.0f),float3(0.324f,0.444f,0.610f),darkMode);
        float carry=mix(0.268f,0.245f,darkMode);
        rgb=mix(light,tint,carry*(0.43f+0.57f*norm));
        float glint=pow(sat(abs(dot(n,baseDir)+0.22f*along)),5.5f);
        float line=smoothLine(d-0.52f,0.46f,displayScale);
        float lower=smoothLine(d-1.34f,0.89f,displayScale);
        float glimmer=0.107f+0.34f*glint+0.117f*max(-n.y,0.0f)+0.065f*dot(light,LUMA);
        rgb*=1.0f-lower*(0.037f+0.074f*max(0.0f,n.y));
        rgb=mix(rgb,float3(1.0f),clamp(line*glimmer+0.031f*glint*gauss(d/4.0f),0.0f,1.0f));
    }
    return mix(original,half4(half3(rgb),1.0h),half(coverage));
}

// Exact Prism analytical vector-sharp crystal slider for SwiftUI (6.2pt rail + 48x31.6pt crystal lens)
[[ stitchable ]] half4 glassomSlider(float2 position, SwiftUI::Layer layer, float4 bounds,
                                      float4 sliderRect, float value, float4 accentCol,
                                      float darkMode, float contrast, float displayScale){
    using namespace xg;
    const half4 orig=layer.sample(position);
    float2 p=position-sliderRect.xy;
    float2 sz=sliderRect.zw;
    if(p.x<-8.f||p.y<-8.f||p.x>sz.x+8.f||p.y>sz.y+8.f) return orig;
    float cy=sz.y*0.5f;
    float2 h=float2(24.0f,15.8f);
    float left=h.x;
    float right=max(left+1.0f,sz.x-h.x);
    float at=mix(left,right,sat(value));
    float2 a=p-float2(at,cy);
    float r=h.y;
    float2 edge=a-clamp(a,-h+r,h-r);
    float len=length(edge);
    float2 n=edge/max(0.001f,len);
    float sd=len+min(max(abs(a.x)-h.x+r,abs(a.y)-h.y+r),0.0f)-r;
    float d=max(0.0f,-sd);

    float fieldOut=railAt(p,left,right,cy,3.1f,displayScale);
    float fillOut=railAt(p,left,at,cy,3.1f,displayScale)*smoothstep(0.0f,1.0f,at-left);
    float3 muted=mix(float3(0.05f,0.17f,0.29f),float3(0.94f,0.966f,1.0f),darkMode);
    float castDist=boxDist(a-float2(0.0f,2.0f),h,r);
    float shadow=0.22f*peak(max(0.0f,castDist)/6.5f)*(1.0f-0.72f*fieldOut);

    float3 outRgb=float3(orig.rgb);
    outRgb=mix(outRgb,muted,(0.20f+0.09f*darkMode)*fieldOut);
    outRgb=mix(outRgb,accentCol.rgb,fillOut);
    outRgb*=1.0f-shadow;

    float tCov=cov(sd,displayScale);
    if(tCov<=0.001f) return half4(half3(outRgb),orig.a);

    float gain=peak(len/r);
    float2 q=p-a*float2(0.24f,0.44f)*gain;
    float3 plate=sampleAt(layer,bounds,sliderRect.xy+q).rgb;
    float field=railAt(q,left,right,cy,3.1f,displayScale);
    float fillAt=railAt(q,left,at,cy,3.1f,displayScale)*smoothstep(0.0f,1.0f,at-left);
    float3 outer=mix(plate,muted,(0.20f+0.09f*darkMode)*field);
    outer=mix(outer,accentCol.rgb,fillAt);

    float3 glass=mix(outer,mix(float3(1.0f),float3(0.60f,0.73f,0.88f),darkMode),(0.34f-0.075f*darkMode)*(1.0f-0.64f*field));
    float f=peak(d/4.6f);
    float ring=smoothLine(d-0.52f,0.46f,displayScale);
    float flare=pow(sat(abs(dot(n,float2(0.56f,0.83f)))),4.0f);
    if(contrast<0.5f){
        float fR=railAt(q+a*0.045f,left,at,cy,3.1f,displayScale);
        float fB=railAt(q-a*0.045f,left,at,cy,3.1f,displayScale);
        glass.rb=mix(glass.rb,mix(plate.rb,accentCol.rb,float2(fR,fB)),0.42f*f);
    }
    glass*=1.0f-0.076f*f;
    glass=mix(glass,float3(1.0f),clamp(ring*(0.40f+0.52f*flare),0.0f,1.0f));
    glass+=f*0.08f*flare;
    return half4(half3(mix(outRgb,glass,tCov)),orig.a);
}

// Exact Prism Day/Night Eclipse crystal toggle switch for SwiftUI (sin(pi*t) liquid spring stretch)
[[ stitchable ]] half4 glassomSwitch(float2 position, SwiftUI::Layer layer, float4 bounds,
                                      float4 switchRect, float t, float4 accentCol,
                                      float darkMode, float contrast, float displayScale){
    using namespace xg;
    const half4 orig=layer.sample(position);
    float2 p=position-switchRect.xy;
    float2 sz=switchRect.zw;
    if(p.x<-4.f||p.y<-4.f||p.x>sz.x+4.f||p.y>sz.y+4.f) return orig;
    float2 center=sz*0.5f;
    float2 trH=float2(30.0f,15.5f);
    float trSd=boxDist(p-center,trH,trH.y);
    float trCov=cov(trSd,displayScale);
    float outDist=boxDist(p-center-float2(0.0f,1.4f),trH,trH.y);
    float outShadow=0.11f*peak(max(0.0f,outDist)/4.2f);
    float3 bgOut=float3(orig.rgb)*(1.0f-outShadow);
    if(trCov<=0.001f) return half4(half3(bgOut),orig.a);

    float3 base=switchTrack(layer,bounds,switchRect,p,center,trH,t,accentCol,darkMode,displayScale);
    float pulse=sin(3.14159265f*sat(t));
    float2 thH=float2(14.5f+1.8f*pulse,12.6f+0.35f*pulse);
    float travel=trH.x-thH.x-2.6f;
    float2 thCenter=center+float2(mix(-travel,travel,sat(t)),0.0f);
    float2 a=p-thCenter;
    float r=thH.y;
    float2 e=a-clamp(a,-thH+r,thH-r);
    float len=length(e);
    float2 n=e/max(0.001f,len);
    float sd=len+min(max(abs(a.x)-thH.x+r,abs(a.y)-thH.y+r),0.0f)-r;
    float d=max(0.0f,-sd);

    float shade=boxDist(a-float2(0.0f,1.6f),thH,r);
    float shadow=0.15f*peak(max(0.0f,shade)/5.2f)+0.055f*smoothLine(sd-0.55f,1.1f,displayScale);
    base*=1.0f-shadow;

    float thCov=cov(sd,displayScale);
    if(thCov>0.001f){
        float bevel=min(0.88f*r,12.0f);
        float f=sat(1.0f-d/bevel);
        float2 v=n*meniscusOffset(f,bevel,1.22f,1.58f,0.62f)+0.16f*a;
        float2 q=p-v;
        float3 light=switchTrack(layer,bounds,switchRect,q,center,trH,t,accentCol,darkMode,displayScale);
        float facet=peak((d-1.3f)/4.8f);
        if(facet>0.001f&&contrast<0.5f){
            float2 shift=v*min(0.20f,2.4f/max(0.001f,length(v)));
            light.r=mix(light.r,switchTrack(layer,bounds,switchRect,q+shift,center,trH,t,accentCol,darkMode,displayScale).r,facet*0.58f);
            light.b=mix(light.b,switchTrack(layer,bounds,switchRect,q-shift,center,trH,t,accentCol,darkMode,displayScale).b,facet*0.58f);
        }
        float norm=smoothstep(0.2f,6.8f,d);
        float3 crystalTint=mix(float3(0.985f,0.994f,1.0f),float3(0.86f,0.94f,1.0f),darkMode);
        float3 chip=mix(light,crystalTint,mix(0.46f,0.36f,darkMode)*(0.28f+0.72f*norm));
        float2 lDir=normalize(float2(0.56f,0.83f));
        float glint=pow(sat(abs(dot(n,lDir)+0.22f*dot(a/thH,float2(-n.y,n.x)))),5.0f);
        float line=smoothLine(d-0.50f,0.46f,displayScale);
        float lower=smoothLine(d-1.25f,0.85f,displayScale);
        float glimmer=0.24f+0.58f*glint+0.16f*max(-n.y,0.0f);
        chip*=1.0f-lower*(0.042f+0.078f*max(0.0f,n.y));
        chip=mix(chip,float3(1.0f),clamp(line*glimmer+0.055f*glint*gauss(d/3.8f),0.0f,1.0f));
        base=mix(base,chip,thCov);
    }
    return half4(half3(mix(bgOut,base,trCov)),orig.a);
}

// Dew over any backdrop. All blurring happens here, so it costs about twice a Prism pane.
[[ stitchable ]] half4 glassomDew(float2 position, SwiftUI::Layer layer, float4 bounds,
                                   float4 paneRect, float corner, float mist, float solid, float night,
                                   float frost, float4 tint, float displayScale){
    using namespace xg;
    const half4 original=layer.sample(position);
    float2 h=paneRect.zw*0.5f,a=position-paneRect.xy-h;
    float r=min(min(h.x,h.y),corner);
    if(boxDist(a,h,r)>48.0f)return original;
    Dew g=dewAt(a,h,r,1.0f-0.25f*mist);
    float cover=dewCover(g,displayScale);
    float3 rgb=cover<1.0f?float3(original.rgb)*dewAround(float3(original.rgb),g,a,h,r,mist,night):float3(0.0f);
    if(cover>0.0f){
        float2 at=position-g.n*g.shift,side=float2(-g.n.y,g.n.x);
        float px=1.0f/max(1.0f,displayScale),sigma=dewNearSigma(g,mist,frost),wide=max(sigma,0.45f*px*g.squeeze);
        float3 c=float3(0.0f);
        if(wide<0.6f*px)c=sampleAt(layer,bounds,at).rgb;
        else{
            for(int i=0;i<12;i++)c+=sampleAt(layer,bounds,at+g.n*DEW_NEAR[i].x*wide+side*DEW_NEAR[i].y*sigma).rgb;
            c/=12.0f;
        }
        if(mist>0.0f){
            // Turning the taps from pixel to pixel leaves a fine grain instead of repeated outlines.
            float2 cell=floor(position*displayScale);
            float turn=6.2831853f*fract(52.9829189f*fract(dot(cell,float2(0.06711056f,0.00583715f))));
            float2 u=14.5f*float2(cos(turn),sin(turn)),v=float2(-u.y,u.x);
            float3 far=float3(0.0f);
            for(int i=0;i<32;i++)far+=sampleAt(layer,bounds,position+DEW_FAR[i].x*u+DEW_FAR[i].y*v).rgb;
            c=dewLayers(c,far/32.0f,mist,night);
        }
        rgb=mix(rgb,dewBody(c,g,mist,solid,night,tint),cover);
    }
    return half4(half3(rgb),original.a);
}

// Dew over a backdrop prepared by GlassomBackdrop. A color effect as large as the pane and its shadow, clear outside.
[[ stitchable ]] half4 glassomDewScene(float2 position, half4, float4 bounds, float margin, float2 origin, float2 scene, float corner,
                                        float mist, float solid, float night, float frost, float4 tint,
                                        float displayScale, device const float *slots, int count, texture2d<half> atlas){
    using namespace xg;
    if(count<20)return half4(0.0h);
    const float2 p=origin+position-bounds.xy,unit=1.0f/max(scene,float2(1.0f));
    float2 h=max(float2(0.5f),bounds.zw*0.5f-margin),a=position-bounds.xy-bounds.zw*0.5f;
    float r=min(min(h.x,h.y),corner);
    // Most of the margin is empty, because the shadow of a small pane is short.
    if(boxDist(a,h,r)>12.0f+40.0f*sat((2.0f*min(h.x,h.y)-60.0f)/90.0f))return half4(0.0h);
    Dew g=dewAt(a,h,r,1.0f-0.25f*mist);
    float cover=dewCover(g,displayScale);
    float4 rgba=float4(0.0f);
    if(cover<1.0f){
        // Over this very backdrop the result equals a multiplication channel by channel.
        float3 c=dewLevel(atlas,slots,0,p*unit),keep=dewAround(c,g,a,h,r,mist,night);
        float least=min(keep.r,min(keep.g,keep.b));
        rgba=float4(c*(keep-least),1.0f-least);
    }
    if(cover>0.0f){
        const float level[5]={0.0f,1.44f,3.0f,7.0f,14.5f};
        float sigma=dewNearSigma(g,mist,frost),px=1.0f/max(1.0f,displayScale);
        int k=sigma<level[1]?0:sigma<level[2]?1:2;
        float f=sat((sigma*sigma-level[k]*level[k])/(level[k+1]*level[k+1]-level[k]*level[k]));
        // Where the backdrop is squeezed, read across the whole stretch one point covers.
        int n=clamp(int(ceil(g.squeeze*0.7f)),1,5);
        float2 at=p-g.n*g.shift;
        float3 c=float3(0.0f);
        for(int i=0;i<n;i++){
            float2 uv=(at+g.n*(float(i)-0.5f*float(n-1))*px*g.squeeze/float(n))*unit;
            c+=mix(dewLevel(atlas,slots,k,uv),dewLevel(atlas,slots,k+1,uv),f);
        }
        c/=float(n);
        if(mist>0.0f)c=dewLayers(c,dewLevel(atlas,slots,4,p*unit),mist,night);
        rgba=mix(rgba,float4(dewBody(c,g,mist,solid,night,tint),1.0f),cover);
    }
    return half4(rgba);
}

// A Dew thumb: a white pill at rest (lift 0), a clear lens over its own track while held (lift 1).
// The layer may be transparent, so every step is a premultiplied source-over.
[[ stitchable ]] half4 glassomDewLens(float2 position, SwiftUI::Layer layer, float4 bounds,
                                       float4 lensRect, float corner, float lift, float night, float displayScale){
    using namespace xg;
    const float4 under=float4(layer.sample(position));
    float2 h=lensRect.zw*0.5f,a=position-lensRect.xy-h;
    float r=min(min(h.x,h.y),corner);
    if(boxDist(a,h,r)>24.0f)return half4(under);
    Dew g=dewAt(a,h,r,0.55f);
    float cover=dewCover(g,displayScale);
    float4 rgba=under;
    // Clear glass casts a soft ring, 8pt further down, that also shows through the glass itself.
    float ringDist=boxDist(a-float2(0.0f,8.0f),h-2.0f,r-2.0f),dark=mix(0.075f,0.20f,night);
    if(cover<1.0f){
        float rest=0.115f/(1.0f+exp(0.38f*boxDist(a-float2(0.0f,1.0f),h,r)));
        float shade=mix(rest,dark*exp(-ringDist*ringDist/20.0f),lift);
        // Over a transparent layer the backdrop is unknown. Assume a middle tone.
        float l=mix(0.4f,dot(under.rgb,DEW_LUMA)/max(under.a,0.001f),under.a);
        float ring=0.6f*lift*sat(1.125f-1.35f*max(0.0f,g.sd))*(1.0f-0.667f*l);
        float dim=1.0f-(1.0f-shade)*(1.0f-ring);
        rgba=float4(under.rgb*(1.0f-dim),under.a+(1.0f-under.a)*dim);
    }
    if(cover>0.0f){
        float px=1.0f/max(1.0f,displayScale);
        int n=clamp(int(ceil(g.squeeze*0.7f)),1,5);
        float4 c=float4(0.0f);
        for(int i=0;i<n;i++)c+=sampleAt(layer,bounds,position-g.n*(g.shift-(float(i)-0.5f*float(n-1))*px*g.squeeze/float(n)));
        c/=float(n);
        float4 lens=float4(0.90f*c.rgb+0.098f,0.90f*c.a+0.10f);
        float through=1.0f-(dark+0.012f)*exp(-ringDist*ringDist/28.0f);
        lens=float4(lens.rgb*through,1.0f-(1.0f-lens.a)*through);
        float3 solidColor=mix(float3(0.4f),c.rgb/max(c.a,0.001f),c.a);
        lens.rgb+=dewLight(clamp(solidColor,0.0f,1.0f),solidColor,g,1.0f,night,a.y>0.0f?0.6f:0.0f);
        rgba=mix(rgba,mix(float4(1.0f),lens,lift),cover);
    }
    return half4(rgba);
}
