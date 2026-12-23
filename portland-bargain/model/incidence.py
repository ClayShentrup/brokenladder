#!/usr/bin/env python3
"""Bottom-fifth household net effect vs. status quo (street fee in force), no waiver. All inputs are assumptions; ranges are triangular."""
import random, statistics as st
random.seed(1); HH=285_000; Q1=HH*.2; T=lambda lo,mid,hi: random.triangular(lo,hi,mid)
def run(check=18e6, g=T):
    toll=56e6; res=g(.55,.62,.75)          # share of toll paid by city residents (page: 62%)
    q=g(.04,.06,.10)                       # bottom fifth's share of residents' peak driving into the center
    rent=.82; full=rent*100.80+(1-rent)*144
    disc=g(0,.5,.8)                        # average street-fee discount this group really gets
    fee=full*(1-disc)
    biz=46.5e6*.30*g(.3,.5,.8)*g(.06,.08,.10)/Q1   # business street fee passed through to local shoppers/workers
    curb=g(14e6,18.5e6,25e6); cp=curb*g(.5,.65,.8)*g(.04,.07,.10)/Q1
    lot=(37e6-curb)*g(0,.1,.35)*.65*.07/Q1 # stall tax mostly stays with lot owners; small part reaches parkers
    cut=7e6*.3*g(.02,.05,.08)/Q1           # business tax ramp + surtax repeal reaching this group
    return dict(check=check/HH, fee=fee, biz=biz, toll=-toll*res*q/Q1, curb=-cp, lot=-lot, bizcut=cut)
mid=run(g=lambda a,b,c:b); print({k:round(v) for k,v in mid.items()},'NET',round(sum(mid.values())))
for c in (18e6,30e6):
    s=sorted(sum(run(c).values()) for _ in range(100_000)); print('check $%d'%(c/HH),'median',round(st.median(s)),'90%% range %d to %d'%(s[5000],s[95000]),'share of draws > 0: %.3f'%(sum(x>0 for x in s)/1e5))
for price in (4,5,6):
    n=56e6/(price*250)*.62*.06; print(f'${price}: daily-driver-equivalents in bottom fifth {n:.0f} = {n/Q1:.1%} (at 10% share {n/Q1*10/6:.1%}); yearly toll ${price*250}')
nd={k:v for k,v in mid.items() if k!='toll'}; print('household that never drives in at peak:',round(sum(nd.values())),'| daily peak driver at $5:',round(sum(nd.values())-1250),'| minus time saved 5-10 min/day at $10/h:',round(250*5/60*10),round(250*10/60*10))
print('discounts: full fee',round(.82*100.8+.18*144),'no-discount net',round(sum(mid.values())+mid['fee']))
