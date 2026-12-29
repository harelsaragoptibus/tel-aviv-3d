// Small CPU-only detector for the municipal orthophoto, 8 pixels/metre.
// Input coordinates are pixel centres. Y goes down. No network or ML.
#include <algorithm>
#include <cmath>
#include <vector>
#include <cstdint>
using std::abs;
using std::min;
using std::max;
using std::vector;
namespace {
struct XY {
    float x,y;
    XY operator+(XY p)const{return {x+p.x,y+p.y};}
    XY operator-(XY p)const{return {x-p.x,y-p.y};}
    XY operator*(float k)const{return {x*k,y*k};}
    float sq()const{return x*x+y*y;}
};
struct Raster {
    int w,h;
    const uint8_t *px;
    int off(XY p)const{return 3*(int(p.y+.5f)*w+int(p.x+.5f));}
    int val(int i)const{return (px[i]+2*px[i+1]+px[i+2])/4;}
    int at(XY p)const{return val(off(p));}
    bool within(XY p,int r)const{return p.x>=r&&p.y>=r&&p.x<w-r&&p.y<h-r;}
};
struct Edge { int i,j,k,l,u; float weight; };
struct Shift { XY p; float response,overlap,raw; };
inline float cap(float t,float a=0,float b=1){return t<a?a:t>b?b:t;}
// Fit the ground outline to the roof rim before sampling. In the
// orthophoto the displacement grows with height above the bare terrain.
// Prefer a light inner rim and contrast across the facade. Integrate over the
// perimeter to reduce sensitivity to short runs of shadow and furniture. Reject low-coverage outlines.
Shift registration(const Raster& im,const vector<XY>& ring,float height){
    float area=0;
    int n=ring.size();
    for(int j=0;j<n;j++){
        XY p=ring[j],q=ring[(j+1)%n];
        area+=p.x*q.y-p.y*q.x;
    }
    vector<Edge> edges;
    float total=0;
    float search=cap(height*.267f*8+6,16,52);
    for(int j=0;j<n;j++){
        XY p=ring[j],d=ring[(j+1)%n]-p;
        const float len=sqrt(d.sq());
        if(len<11)continue;
        const int k=std::ceil(len/8);
        XY u=XY{-d.y,d.x}*((area>0?1:-1)/len);
        for(int i=0;i<k;i++){
            XY v=p+d*((i+.5f)/k);
            if(!im.within(v,search+11))continue;
            float weight=cap(len*.015f,.33f);
            edges.push_back({im.off(v+u*2.56f),im.off(v-u*3.42f),im.off(v+u*6.32f),
                             im.off(v-u*7.8f),im.off(v+u*.63f),weight});
            total+=weight;
        }
    }
    if(total<17)return {{0,0},0,0,0};
    auto score=[&](int x,int y){
        float response=0,matches=0;int offset=3*(x+y*im.w);
        for(auto& e:edges){
            int in=im.val(e.i+offset),out=im.val(e.j+offset);
            int in2=im.val(e.k+offset),out2=im.val(e.l+offset);
            int rim=im.val(e.u+offset);
            float c=.57f*(in-out)+.43f*(in2-out2);
            float light=max(in,rim);
            float lift=cap((light-93)/89);
            float match=cap(c/94,-.17f)*(.64f+.36f*lift);
            float edge=cap((max(in,rim)-out)/118.f,-.08f);
            response+=(.59f*match+.27f*edge+.14f*lift)*e.weight;
            if(c>34&&light>117)matches+=e.weight;
        }
        response/=total;matches/=total;
        return Shift{{float(x),float(y)},response-.078f*(x*x+y*y)/(search*search),matches,response};
    };
    Shift best=score(0,0);
    for(int step:{5,2,1}){
        int d=step==5?int(search/step)*step:step*3;
        int cx=best.p.x,cy=best.p.y;
        for(int y=cy-d;y<=cy+d;y+=step)for(int x=cx-d;x<=cx+d;x+=step){
            if(abs(x)>search||abs(y)>search)continue;
            auto s=score(x,y);
            if(s.response>best.response)best=s;
        }
    }
    return best;
}
bool inside(XY a,const vector<XY>& ring){
    bool yes=false;
    for(int i=0,j=ring.size()-1;i<int(ring.size());j=i++){
        XY p=ring[i],q=ring[j];
        if((p.y>a.y)!=(q.y>a.y) && a.x < p.x+(q.x-p.x)*(a.y-p.y)/(q.y-p.y))yes=!yes;
    }
    return yes;
}
// A bounded, oriented patch of a dark glazed panel with a much
// brighter cylinder immediately to its north. Work in pixel offsets.
struct Fit {
    XY centre;
    float angle,score,tank,glass,roundness,contrast;
};
struct Shape {
    float angle;
    int centre[12],left[3],right[3],bottom[4],white[7];
    Shape(float a,int width):angle(a){
        float c=cos(a),s=sin(a);
        auto off=[&](float x,float y){
            return 3*(int(round(c*x+s*y))+width*int(round(c*y-s*x)));
        };
        for(int j=0;j<4;j++)for(int i=0;i<3;i++)
            centre[j*3+i]=off(-3.26f+i*3.26f,-3.8f+j*2.91f);
        for(int j=0;j<3;j++){
            left[j]=off(-7.9f,-3.5f+j*3.7f);right[j]=off(7.9f,-3.5f+j*3.7f);
        }
        for(int j=0;j<4;j++){
            bottom[j]=off(-3+j*2,8.8f);
        }
        for(int j=0;j<7;j++)white[j]=off(-4.5f+j*1.5f,-8.36f);
    }
};

template<size_t N>
float mean(const Raster& im,int o,const int (&shape)[N]){
    int s=0;
    for(int j:shape)s+=im.val(j+o);
    return float(s)/N;
}
Fit evaluate(const Raster& im,XY q,int o,const Shape& s){
    int lo=255,hi=0,sum=0,blue=0,cold=0;
    for(int j:s.centre){
        int p=j+o,y=im.val(p);
        lo=min(lo,y);hi=max(hi,y);
        sum+=y;cold+=im.px[p+2]-im.px[p+1];blue+=im.px[p+2]-im.px[p];
    }
    const float v=sum*(1.f/12);
    if(v<37||v>122||hi>150||hi-lo>92||blue<125||cold>165)return {};
    float brightest=0,second=0;
    for(int j:s.white){
        int h=im.val(o+j);
        if(h>brightest){second=brightest;brightest=h;}
        else if(h>second)second=h;
    }
    const float tank=(brightest+second)*.5f;
    if(tank<151||tank-v<58)return {};
    float a=mean(im,o,s.left),b=mean(im,o,s.right),c=mean(im,o,s.bottom);
    float darkest=min(min(a,b),c),peak=max(max(a,b),c);
    float strength=((a+b+c)-3*v)/3;
    if(strength<21||peak-v<41||c-v<11)return {};
    float edge=.48f*cap(strength/85)+.27f*cap((darkest-v+2)/50)+.25f*cap((c-v)/86);
    float light=cap((tank-146)/61)*.7f+.3f*cap((tank-v)/137);
    float hue=cap((blue/12-4)/26);
    // A vertical tank has a sunlit circular cap interrupted by a short
    // shadow. A long white parapet against a dark roof also fits the
    // rectangle above but has no local maximum at this scale.
    float capPeak=0,roundness=0;
    for(int j=0;j<7;j++){
        int centre=o+s.white[j];
        for(int dy=-2;dy<=2;dy+=2){
            int p=centre+3*im.w*dy;
            float core=(4*im.val(p)+im.val(p-3)+im.val(p+3)+im.val(p-3*im.w)+im.val(p+3*im.w))*.125f;
            if(core<160)continue;
            float shadow=0;
            int count=0;
            for(int k:{-4*im.w,4*im.w,-4,4,-3*im.w+3,-3*im.w-3,3*im.w+3,3*im.w-3}){
                int z=im.val(p+k*3);
                shadow+=cap((core-z)/121.f);
                if(z+44<core)count++;
            }
            float local=cap((core-151)/63)*.32f+cap((count-2)*.25f)*.38f+.30f*cap(shadow*.195f);
            if(local>roundness){capPeak=core;roundness=local;}
        }
    }
    if(roundness<.4f||capPeak<169||v<56||strength<37||a-v<4||b-v<4||c-v<22)return {};
    // Reject dark corridors and the edges of long parapets. Look for
    // a return to a lighter substrate below and across the collector.
    float co=cos(s.angle),si=sin(s.angle);
    auto at=[&](int x,int y) {
        return im.at({q.x+co*x+si*y,q.y+co*y-si*x});
    };
    float side=0;
    for(const int dir:{-1,1}){
        int light=0;
        for(int y:{-4,-2,1,4})for(int x:{7,9,11})
            light+=at(x*dir,y)>v+34;
        if(light<2)return {};
        side+=min(light,6);
    }
    int foot=0,front=0,back=0;
    for(int x:{-5,-3,-1,1,3,5}){
        for(int y:{8,10,12})foot+=at(x,y)>v+40;
        for(int y:{-12,-14,-16})back+=at(x,y)>v+26;
        for(int y:{-7,-9,-11})front+=at(x,y)>v+35;
    }
    if(foot<9||back<3||front<2||side<7)return {};
    float regular=cap((75-(hi-lo))/50);
    float match=.262f*edge+.13f*light+.15f*regular+.108f*hue+.35f*roundness;
    return {q,s.angle,match,capPeak,v,roundness*237,strength};
}
}
extern "C" int survey(int w,int h,const uint8_t* photo, int count,const float* xy,float height,
                      float* output,int capacity){
    Raster im{w,h,photo};
    vector<XY> ring;
    int x0=w,y0=h,x1=0,y1=0;
    for(int j=0;j<count;j++){
        XY a={xy[2*j],xy[2*j+1]};
        ring.push_back(a);
        x0=min(x0,int(a.x));y0=min(y0,int(a.y));
        x1=max(x1,int(a.x)+1);y1=max(y1,int(a.y)+1);
    }
    Shift shift=registration(im,ring,height);
    output[0]=shift.p.x;output[1]=shift.p.y;
    output[2]=shift.raw;output[3]=shift.overlap;
    if(shift.raw<.19f||shift.overlap<.15f)return 0;
    vector<Shape> possible;
    for(int j=-4;j<=4;j++)possible.emplace_back(.173f*j,w);
    vector<Fit> candidates;
    for(int y=y0+1;y<=y1;y+=2)for(int x=x0+1;x<=x1;x+=2){
        XY origin={float(x),float(y)},q=origin+shift.p;
        if(!im.within(q,21))continue;
        const int offset=im.off(q),v=im.val(offset);
        const auto px=im.px+offset;
        if(v>123||v<39||px[2]<px[0]+3||px[1]>px[2]+8||!inside(origin,ring))continue;
        Fit best={};
        for(auto& s:possible){
            auto f=evaluate(im,q,offset,s);
            if(f.score>best.score)best=f;
        }
        if(best.score>.42f)candidates.push_back(best);
    }
    // Maximise locally and suppress duplicates at adjacent orientations.
    std::sort(candidates.begin(),candidates.end(),[](const Fit& a,const Fit& b){return a.score>b.score;});
    vector<Fit> final;
    for(const auto& f:candidates){
        if(int(final.size())>=capacity)break;
        bool clear=true;
        for(auto& e:final)if((e.centre-f.centre).sq()<125){clear=false;break;}
        if(!clear)continue;
        float *g=output+4+final.size()*8;
        g[0]=f.centre.x;g[1]=f.centre.y;g[2]=f.angle;g[3]=f.score;
        g[4]=f.tank;g[5]=f.glass;g[6]=f.roundness;g[7]=f.contrast;
        final.push_back(f);
    }
    return int(final.size());
}
