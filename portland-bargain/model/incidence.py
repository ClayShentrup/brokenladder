#!/usr/bin/env python3
"""Bottom-fifth household net effect vs. status quo (street fee in force), no waiver. All inputs are assumptions; ranges are triangular."""
import random, statistics as st
random.seed(1); HH=285_000; Q1=HH*.2; T=lambda lo,mid,hi: random.triangular(lo,hi,mid)
def run(check=18e6, g=T, toll=69e6, C=(11e6,15e6,20e6), L=15e6):
    # toll = GROSS paid by drivers ($56M net + ~18% operating cost); C = curb revenue range; L = stall charge
    res=g(.55,.62,.75)          # share of toll paid by city residents (page: 62%)
    q=g(.04,.06,.10)                       # bottom fifth's share of residents' peak driving into the center
    rent=.82; full=rent*100.80+(1-rent)*144
    disc=g(0,.5,.8)                        # average street-fee discount this group really gets
    fee=full*(1-disc)
    biz=46.5e6*.30*g(.3,.5,.8)*g(.06,.08,.10)/Q1   # business street fee passed through to local shoppers/workers
    curb=g(*C); cp=curb*g(.5,.65,.8)*g(.04,.07,.10)/Q1
    lot=L*g(0,.1,.35)*.65*.07/Q1 # stall tax mostly stays with lot owners; small part reaches parkers
    cut=7e6*.3*g(.02,.05,.08)/Q1           # business tax ramp + surtax repeal reaching this group
    return dict(check=check/HH, fee=fee, biz=biz, toll=-toll*res*q/Q1, curb=-cp, lot=-lot, bizcut=cut)
if __name__=='__main__':
    m=lambda a,b,c:b
    for name,kw in (('v2.5 (56 gross)',dict(toll=56e6,C=(14e6,18.5e6,25e6),L=18.5e6)),('56 net/69 gross, curb 22',dict(C=(16e6,22e6,28e6))),('56 net/69 gross, curb 15',{})):
        mid=run(g=m,**kw); net=sum(mid.values()); nd=net-mid['toll']; per=-mid['toll']/6; full=.82*100.8+.18*144
        r=sorted(sum(run(**kw).values()) for _ in range(100_000))
        print(name,{k:round(v,1) for k,v in mid.items()}); print('  net',round(net),'range %d to %d'%(r[5000],r[95000]),'| $96 check',round(net+9.5e6/HH),'| never drives',round(nd),'| daily driver',round(nd-1250),'| break-even trips %.1f'%(nd/5),
          '| break-even share 80/50/0%% off: %.0f %.0f %.0f'%((nd-mid['fee']+.2*full)/per,nd/per,(nd-mid['fee']+full)/per),'| daily drivers %.1f%%'%(kw.get('toll',69e6)/1250*.62*.06/Q1*100))
    for curb in (12,15,18,22): print('curb',curb,'GF after check+repairs: %.1f to %.1f'%(curb+15-18-9.6,curb+15-18-7))
    print('FY28 if curb scaled to 15: %.1f'%(16*15/22+12-8.3-18),'FY29: %.1f'%(20*15/22+15-8.3-18),'| gross for 56 net at 18.4%%: %.1f'%(56/(1-.184)),'entries',round(56e6/(1-.184)/1250))
