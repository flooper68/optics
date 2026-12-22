import { derivedVolume1D, derivedVolume2D } from './rcwa-derived-volume';
import { derivedStackVolume, type StackFieldModel } from './rcwa-stack-volume';
import type { RCWAResult, FieldBounds } from './rcwa';
import type { RCWA2DResult } from './rcwa-2d';
import type { IncoherentResult } from './rcwa-incoherent';
import type { Illumination } from './rcwa-beam';
export type VolumeRequest = {kind:'one';result:RCWAResult;illumination:Illumination;bounds?:FieldBounds}|{kind:'two';result:RCWA2DResult}|{kind:'stack';result:IncoherentResult};
self.onmessage=({data}:MessageEvent<{request:VolumeRequest;size:number;model:StackFieldModel}>)=>{
  try{const progress=(progress:number)=>self.postMessage({progress}),r=data.request;
    const volume=r.kind==='one'?derivedVolume1D(r.result,r.illumination,data.size,r.bounds,progress):r.kind==='two'?derivedVolume2D(r.result,data.size,progress):derivedStackVolume(r.result,data.model,data.size,progress);
    self.postMessage({volume},{transfer:[...Object.values(volume.values).map(v=>v.buffer),volume.flow.buffer]});
  }catch(error){self.postMessage({error:error instanceof Error?error.message:String(error)});}
};
