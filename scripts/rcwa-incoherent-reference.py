"""Run the original SciApp numerical bodies against tabulated material spectra.
Usage: python scripts/rcwa-incoherent-reference.py /path/to/SciApp > src/lib/rcwa-incoherent-reference.json
NumPy/SciPy are development-only dependencies. Reference SciApp commit:
4399b0818df2fb29a5633205a3acee9b7f24470a. No notebook outputs are used as truth.
"""
import sys, pathlib, json, contextlib, io, ast, math
import numpy as np
sys.dont_write_bytecode = True
np.sctypeDict['cfloat'] = np.complex128
source = pathlib.Path(sys.argv[1])
sys.path.insert(0, str(source / 'python'))
import funkce as original

def material(name, wavelength):
    data = np.loadtxt(source / 'python/tests/data' / (name + '.csv'), skiprows=1)
    return np.interp(wavelength, data[:,0]/10, data[:,1]) - 1j*np.interp(wavelength, data[:,0]/10, data[:,2])
def tensor(e): return [e,0,0,0,e,0,0,0,e]
def layer(d, fill, ridge, gap):
    return dict(width=d, periodic=True, coherent=True, materials=[dict(permittivity=tensor(ridge), start=0,stop=fill),dict(permittivity=tensor(gap),start=fill,stop=1)])
# Load the author's 2024 equal-order-correlation projection (private repository) without Numba.
# Only its decorator is removed; its function body runs unchanged.
projection_path = source.parent / 'calculationsApp/python/others/my_lib.py'
projection_ast = ast.parse(projection_path.read_text())
projection_fn = next(n for n in projection_ast.body if isinstance(n, ast.FunctionDef) and n.name == 'prop_trans_symetric_orders')
projection_fn.decorator_list = []
projection_scope = dict(np=np, math=math)
exec(compile(ast.Module(body=[projection_fn], type_ignores=[]), str(projection_path), 'exec'), projection_scope)
original_projection = original.prop_trans
fixtures=[]
for wavelength,angle,coating,placement in [(633,6,0,'substrate'),(532,23,0,'substrate'),(827.5,6,20,'substrate'),(633,12,20,'cap'),(633,0,0,'substrate'),(532,0,20,'substrate')]:
    original.prop_trans = projection_scope['prop_trans_symetric_orders'] if angle == 0 else original_projection
    h=3; fill=.5; height=530; width=2000; period=1000000/740
    eps=material('CCL_grid_substrate',wavelength); coat=material('CCL_grid_coating',wavelength)
    layers=[layer(height,fill,eps,1)] if not coating else [layer(coating,fill,coat,1),layer(height-coating,fill,eps,1),layer(coating,fill,eps,coat)]
    options=dict(n_terms=h,n_select=h,wavelength=wavelength,angle=angle)
    results={}
    for coherent in [True,False]:
        thick=dict(width=width, periodic=False, coherent=coherent,permittivity=tensor(eps))
        structure=dict(superstrate=1,substrate=1,period=period,data=([thick]+layers if placement=='cap' else layers+[thick]))
        with contextlib.redirect_stdout(io.StringIO()):
            subs=original.get_coherent_subsets(structure)
            for sub in subs:
                toeplitz=original.calculate_toeplitz_matrices(sub, options)
                sub['s_matrix']=original.calculate_s_matrix(sub,options,toeplitz)
            matrices=original.calculate_incoherent_partial_waves(subs, options)
        per_pol=[]
        for pol, entry in [('TE',0),('TM',3)]:
            r=[];t=[]
            for order in range(-h,h+1):
                r.append(float(np.real(original.get_order_coh_matrix(matrices[0],h,order)[entry,entry])) * original.diff_eff_coef(order,angle,1,wavelength,period))
                t.append(float(np.real(original.get_order_coh_matrix(matrices[1],h,order)[entry,entry])) * original.diff_eff_coef_trans(order,angle,1,1,wavelength,period))
            per_pol.append(dict(polarization=pol,r=r,t=t))
        results['coherent' if coherent else 'incoherent']=per_pol
    for i,pol in enumerate(['TE','TM']):
        # The legacy 2024 projection indexes its first polarization block only.
        # Use its unmodified symmetric result for TE; TM has independent
        # covariance/energy checks, not a claimed match to this indexing bug.
        if angle == 0 and pol == 'TM': continue
        fixtures.append(dict(settings=dict(wavelength=wavelength,angle=angle,coatingThickness=coating,placement=placement,harmonics=h,spacerThickness=width,thicknessSpread=0,polarization=pol),coherent=results['coherent'][i],incoherent=results['incoherent'][i]))
print(json.dumps(fixtures,indent=2))
