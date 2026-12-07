from pathlib import Path
import re,json,sys
p=Path(__file__).parent
base=(p/'base.js').read_text()
channel=sys.argv[1] if len(sys.argv)>1 else 'test'; version=sys.argv[2] if len(sys.argv)>2 else '0.0.0'; commit=sys.argv[3] if len(sys.argv)>3 else '0'*40
assert channel in ('test','official') and re.fullmatch(r'\d+\.\d+\.\d+',version) and re.fullmatch('[a-f0-9]{40}',commit)
modules=','.join(json.dumps(f.stem)+':function(module,exports,require){\n'+f.read_text()+'\n}' for f in sorted((p/'src').glob('*.js')))
ident=dict(component='manager',packageId='sam',channel=channel,version=version,buildCommit=commit,loaderAbi='sam-loader/v2')
tail=base[base.index('};const cache='):base.index('outer.exports=req("manager")')]
(p/'manager-fixture.js').write_text('"use strict";\n(function(outer){const modules={'+modules+tail+'outer.exports=req("manager").manager('+json.dumps(ident)+',outer.filename,"SAM 管理中心");\n})(module);\n')
