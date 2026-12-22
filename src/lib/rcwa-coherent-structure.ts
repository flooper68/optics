import type { StructureLayer, StructureRegion } from './rcwa-incoherent-structure';
export interface CoherentEditorModel {
  dimensions: 1 | 2; wavelength: number; periodX: number; periodY: number; thickness: number; fillX: number; fillY: number;
  solidIndex: number; gapIndex: number; incidentIndex: number; substrateIndex: number; theta: number; phi: number; harmonics: number; polarization: string;
}
export function coherentStructure(s: CoherentEditorModel): StructureLayer[] {
  const region = (id:string,name:string,index:number,start:number,end:number,color:string):StructureRegion=>({id,name,index,material:null,start,end,color});
  const lattice = s.dimensions===2 ? { ratioY:s.periodY/s.periodX,fillX:s.fillX,fillY:s.fillY } : undefined;
  const fill = s.fillX * (s.dimensions===2?s.fillY:1);
  return [
    {id:'incident',name:'Incident medium',kind:'exterior',thickness:null,zStart:null,zEnd:0,lattice,regions:[region('incident:material','Incident medium',s.incidentIndex,-.5,.5,'#c3cddd')]},
    ...(s.thickness>0?[{id:'pattern',name:s.dimensions===2?'Pillar layer':'Lamellar grating',kind:'thin' as const,thickness:s.thickness,zStart:0,zEnd:s.thickness,lattice,regions:[
      ...(fill>0?[region('pattern:solid',s.dimensions===2?'Pillars':'Ridges',s.solidIndex,-s.fillX/2,s.fillX/2,'#7fdbca')]:[]),
      ...(fill<1?[region('pattern:gap','Gap material',s.gapIndex,s.fillX/2,1-s.fillX/2,'#b8c6e5')]:[]),
    ]}]:[]),
    {id:'exit',name:'Substrate half-space',kind:'exterior',thickness:null,zStart:s.thickness,zEnd:null,lattice,regions:[region('exit:material','Substrate',s.substrateIndex,-.5,.5,'#82aaff')]},
  ];
}

/** Disjoint rectangles in a centered unit cell; their areas partition the
 * patterned material and its complement, including fill-fraction endpoints. */
export function rectangularCell(fillX: number, fillY: number, solid: boolean): [number, number, number, number][] {
  const x=fillX/2,y=fillY/2;
  const rectangles: [number,number,number,number][]=solid?[[-x,x,-y,y]]:[[-.5,-x,-.5,.5],[x,.5,-.5,.5],[-x,x,-.5,-y],[-x,x,y,.5]];
  return rectangles.filter(([x0,x1,y0,y1])=>x1>x0&&y1>y0);
}
