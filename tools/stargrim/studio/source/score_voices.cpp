// Stargrim sound stage. New oscillators, measured in seconds and Hertz.
// Section instruments have separate attacks, seats, vibratos and pressure curves.
// Two spectra per sounding body model the timbre change as bow/breath pressure rises.
#include <cmath>
#include <cstdint>
#include <algorithm>
#include <vector>
namespace {
constexpr int R=48000, L=4096;
constexpr double pi=3.14159265358979323846;
struct Rand{
  std::uint32_t s;
  double r(){s=s*1664525u+1013904223u;return double(s)/4294967296.;}
  double n(){return r()*2.-1.;}
};
double smooth(double a){a=std::clamp(a,0.,1.);return a*a*(3.-2.*a);}
double bump(double f,double center,double width){double x=(f-center)/width;return 1./(1+x*x);}
double br(double p){return .55+.45*std::cos(2*pi*p);}
struct Wave {
  float a[L+1]={};
  void mode(int j,double weight,double phase){
    double v=std::sin(phase),w=std::sin(phase-2*pi*j/L),coef=2*std::cos(2*pi*j/L);
    for(int i=0;i<L;++i){a[i]+=v*weight;double u=coef*v-w;w=v;v=u;}
  }
  void norm(){
    double s=0;for(int i=0;i<L;++i)s+=a[i]*a[i];
    double k=std::sqrt(L/(s+1e-18));
    for(auto& x:a)x*=k;
    a[L]=a[0];
  }
  double get(double p){int i=int(p);return a[i]+(a[i+1]-a[i])*(p-i);}
};
}
// Kinds 0 strings, 1 horn, 2 choir, 3 low brass, 4 dry string marcato,
// 5 sub-bass, 6 isolated cello, 7 flute. All tables are made from scratch per player.
extern "C" void section(float *out,int count,int kind,double frequency,double held,double volume,double expression,double pan,int seed){
  Rand rnd{std::uint32_t(seed)};
  int players[]={7,3,8,4,4,1,2,2};
  double attack[]={.32,.135,.46,.084,.027,.118,.165,.115};
  double width[]={.39,.21,.58,.32,.25,.02,.11,.08};
  double cents[]={11.,6.,14.,7.,8.,.5,3.,3.};
  double vap[]={7.,3.,10.,2.,3.,0.,9.,4.};
  int voices=players[kind];
  for(int seat=0;seat<voices;++seat){
    double f=frequency*std::exp2(cents[kind]*rnd.n()/1200.);
    double pos=std::clamp(pan+width[kind]*(2.*(seat+.3+.4*rnd.r())/voices-1.),-.94,.94);
    double gl=volume*std::sqrt((1.-pos)/voices),gr=volume*std::sqrt((1.+pos)/voices);
    double vib=4.1+1.7*rnd.r(),vphase=rnd.r()*2*pi,bphase=rnd.r()*2*pi;
    double start=rnd.r()*std::min(.035,held*.063),atk=std::min(attack[kind]*(.76+.64*rnd.r()),held*.31);
    double phase=rnd.r()*L,gasp=(kind==1||kind==3?-.0065:-.003)*(.35+1.4*rnd.r());
    double bend=(.6+.65*rnd.r())*vap[kind]*.0005776;
    double throat=(kind==2?.83+.34*rnd.r():.96+.08*rnd.r());
    Wave light,full;
    int partials=std::min(92,int(15600/f));
    for(int j=1;j<=partials;++j){
      double hz=f*j*throat,amp=0;
      double ph=rnd.n()*(kind==1?.55:1.6);
      if(kind==0||kind==4||kind==6){
        double body=f<170?1.:1.27;
        double weight=.26+1.35*bump(hz,278*body,73)+.66*bump(hz,455*body,74)+1.2*bump(hz,577*body,170)+.79*bump(hz,1030*body,235)+.52*bump(hz,2260*body,525);
        amp=(.56+.44*weight)*std::abs(std::sin(pi*j*(.143+.008*rnd.n())))/std::pow(j,1.14);
        if(j==1)amp+=.26;
      }else if(kind==1||kind==3){
        double form=(kind==1?758.:484.);
        amp=(.5+1.4*bump(hz,form,form*.67)+.54*bump(hz,form*2.1,300))/std::pow(j,.88);
        if(j==2)amp*=1.4;
      }else if(kind==2){
        amp=(.126+1.1*bump(hz,540,105)+.84*bump(hz,915,195)+.25*bump(hz,2420,312)+.13*bump(hz,3410,410))/std::pow(j,.79);
        if(j==1)amp+=.15;
      }else if(kind==7){
        amp=(j==1?1.:j==2?.16:.33/std::pow(j,1.5));
      }else{
        amp=(j==1?1.:j==2?.58:j==3?.26:j==4?.12:j==5?.06:0);
      }
      amp*=.87+.26*rnd.r();
      double dark[]={1160,760,1800,550,1220,190,1550,900};
      double bright[]={3560,2040,3400,1630,4600,360,3850,2700};
      light.mode(j,amp*std::exp(-hz/dark[kind]),ph);
      full.mode(j,amp*std::exp(-hz/bright[kind]),ph);
    }
    light.norm();full.norm();
    double press=0,pitch=0,power=0,noise=0,t=(double)count/R;
    double release=t-held;
    // 32-sample linear control ramps keep pitch modulation continuous.
    auto update=[&](double u){
      double now=u-start;
      double s=smooth(now/atk)*smooth((t-u)/release);
      if(now<=0)return std::vector<double>{0.,f*L/R,0.};
      double x=std::max(0.,std::min(now/held,1.));
      double curve=.73+.23*br(.74*x+.51)+.055*std::sin(bphase+3.*now);
      double accent=std::exp(-now*9.);
      if(kind==4)curve=(.42+.78*std::exp(-x*3.7))*(1.-.4*x);
      if(kind==1||kind==3)curve=.76+.24*br(.94*x+.44)+.32*accent;
      if(kind==5)curve=.99;
      double pressure=std::clamp(.5+expression*(x-.39)+.13*std::sin(2.9*now+bphase)+.08*std::sin(.63*now+vphase),0.,1.);
      if(kind==4)pressure=.26+.73*std::exp(-12*now);
      if(kind==2)pressure*=.6;
      if(kind==0)pressure*=.79;
      if(kind==3)pressure=std::min(1.,pressure+.53*accent);
      double deviation=bend*(std::sin(vphase+2*pi*vib*now+.31*std::sin(3*now))*(1.-std::exp(-4.1*now))+.25*std::sin(5.6*now+bphase));
      double speed=(f*L/R)*(1.+deviation+gasp*std::exp(-now*21));
      double level=curve*s*(1.+expression*.35*(2*x-1));
      return std::vector<double>{pressure,speed,level};
    };
    pitch=L*f/R;
    for(int i=0;i<count;i+=32){
      int block=std::min(32,count-i);
      auto state=update((double)(i+block)/R);
      double dp=(state[0]-press)/block,ds=(state[1]-pitch)/block,da=(state[2]-power)/block;
      for(int j=0;j<block;++j){
        press+=dp;pitch+=ds;power+=da;
        double a=light.get(phase),b=full.get(phase);
        phase+=pitch;
        if(phase>=L)phase-=L;
        noise=.76*noise+.24*rnd.n();
        double v=(a+(b-a)*press+noise*(kind==7?.089:kind==4?.053:.019))*power;
        out[2*(i+j)]+=v*gl;out[2*(i+j)+1]+=v*gr;
      }
    }
  }
}
// Struck strings and bent alloys. Each partial has independent decay, stretch,
// excitation point and attack transient. Unison strings beat against one another.
extern "C" void struck(float* out,int count,int kind,double f,double decay,double pan,int seed){
  Rand rnd{std::uint32_t(seed)};
  constexpr double glass[]={1.,2.013,3.991,5.39,6.75,8.23,10.64,13.98,15.9,19.06};
  constexpr double sheet[]={1.,1.477,2.065,2.44,3.028,3.648,4.283,6.172,8.03,9.68};
  int partials=kind==0?32:10;
  for(int seat=0;seat<(kind==0?3:2);++seat){
    double fq=f*(1.+(seat==0?0:seat==1?-.00113:.00168));
    for(int n=1;n<=partials;++n){
      double freq=fq*(kind==0?n*std::sqrt(1+.00018*n*n):kind==1?glass[n-1]:sheet[n-1]);
      if(freq>12800)continue;
      double duration=decay/(1.+.105*n+.007*n*n);
      double factor=std::exp(-1./(R*duration));
      double weight=kind==0?std::abs(std::sin(n*.3))/std::pow(n,1.14):1./std::pow(n,1.23);
      double amplitude=weight*(.72+.5*rnd.r());
      double at=std::clamp(pan+.17*rnd.n(),-.9,.9);
      double gl=amplitude*std::sqrt(1-at),gr=amplitude*std::sqrt(1+at);
      double w=2*pi*freq/R,phi=rnd.r()*2*pi;
      double a=std::sin(phi),b=std::sin(phi-w)/factor,coef=2.*factor*std::cos(w);
      for(int i=0;i<count && i<R*duration*8.;++i){
        out[2*i]+=a*gl;out[2*i+1]+=a*gr;
        double x=coef*a-b*factor*factor;b=a;a=x;
      }
    }
  }
}
