// The crew's easing and keyframes: every pose and light in the module moves along these.

/** `x` held to 0 to 1. */
export const sat = (x: number) => Math.min(1, Math.max(0, x));

/** Smoothstep of `x` held to 0 to 1. */
// prettier-ignore
export const ease=(x:number)=>(x=sat(x))*x*(3-2*x);

/** How far `x` is from `l` to `h`, eased, 0 to 1. */
export const ramp = (x: number, l: number, h: number) => ease((x - l) / (h - l));

/** The values a track of keys `[time, ...values]` holds at `t`, eased between the two keys around it and held past
 *  either end. */
// prettier-ignore
export function keys<T extends number[]>(t:number,track:readonly (readonly number[])[]):T{
 const second=track.findIndex(k=>t<=k[0]!)
 if(second<0)return track[track.length-1]!.slice(1) as T
 if(second===0)return track[0]!.slice(1) as T
 const a=track[second-1]!,d=track[second]!,f=ramp(t,a[0]!,d[0]!)
 return d.slice(1).map((v,i)=>a[i+1]!+f*(v-a[i+1]!)) as T
};
