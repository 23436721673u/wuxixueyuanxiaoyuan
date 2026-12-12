"""Build the offline campus model from the supplied HTML and reference archive."""
import argparse
import base64
import io
import json
import math
import re
import statistics
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scripts.survey import prepare
from scripts.imagery import register

ROOT = Path(__file__).resolve().parent


def landscape_layers(plan):
    """Extract planting zones, never raster labels, from the registered plan."""
    size = 1300
    pixels = np.asarray(plan.convert("RGB").resize((size, size)), dtype=np.int16)
    r, g, b = pixels.transpose(2, 0, 1)
    green = (g > r + 3) & (g > b + 13) & (g < 229)
    cover = Image.fromarray(green.astype(np.uint8) * 255).filter(ImageFilter.MedianFilter(5))
    cover = np.asarray(cover.filter(ImageFilter.GaussianBlur(2.2))) / 255
    wooded = green & (g < 144)
    density = np.asarray(Image.fromarray(wooded.astype(np.uint8)*255).filter(ImageFilter.GaussianBlur(5))) / 255
    rng = np.random.default_rng(1770)
    grit = rng.normal(0, 1.4, (size, size, 1))
    paved = np.array([183, 178, 161])
    lawn = np.array([97, 135, 78])
    colors = paved + (lawn-paved)*cover[:,:,None] - density[:,:,None]*19 + grit
    grey=((np.maximum.reduce([r,g,b])-np.minimum.reduce([r,g,b])<13)&(g>96)&(g<186)).astype(np.uint8)*255
    walks=np.asarray(Image.fromarray(grey).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1.1)))/255
    colors-=walks[:,:,None]*(1-cover[:,:,None])*38
    out = io.BytesIO()
    Image.fromarray(np.uint8(np.clip(colors,0,255))).save(out,"JPEG",quality=86)
    trees = []
    for row in range(6, size-6, 10):
        for col in range(6, size-6, 10):
            u,v = col+rng.integers(-4,5), row+rng.integers(-4,5)
            if density[v,u] > .36 and rng.random() < density[v,u]*.68:
                trees.append([float(u)/2,float(v)/2])
    return base64.b64encode(out.getvalue()).decode(), trees


def replace_once(text, marker, replacement):
    if text.count(marker) != 1:
        raise ValueError(f"Unsupported source map near {marker[:40]}")
    return text.replace(marker, replacement, 1)


def road_geometry(html, features):
    # Match the same OSM footprints in both sources to recover the local origin.
    anchors = []
    for match in re.finditer(r'osm:(\d+),area:[^}]+?,pts:(\[\[.*?\]\])}', html):
        points = json.loads(match[2])
        feature = features.get(int(match[1]))
        if not feature or feature["geometry"]["type"] != "Polygon":
            continue
        coordinates = feature["geometry"]["coordinates"][0][:-1]
        if len(points) == len(coordinates):
            anchors.append(([statistics.mean(v[i] for v in coordinates) for i in range(2)],
                            [statistics.mean(v[i] for v in points) for i in range(2)]))
    def fit(axis):
        xs = [p[axis] for p, _ in anchors]
        ys = [p[axis] for _, p in anchors]
        slope = statistics.covariance(xs, ys) / statistics.variance(xs)
        return slope, statistics.mean(ys) - slope * statistics.mean(xs)
    sx, tx = fit(0)
    sy, ty = fit(1)
    roads = []
    for f in features.values():
        prop = f["properties"]
        if prop["kind"] != "highway" or f["geometry"]["type"] != "LineString":
            continue
        points = [[round(x*sx+tx, 2), round(y*sy+ty, 2)] for x,y in f["geometry"]["coordinates"]]
        roads.append({"pts": points, "width": {"primary": 9, "secondary": 7, "residential": 5}.get(prop["highway"], 2)})
    return roads


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("map", type=Path,nargs="?",default=ROOT/"data/base-map.html")
    parser.add_argument("reference", type=Path,nargs="?",default=ROOT/"wuxi_campus_ref")
    args = parser.parse_args()
    html = args.map.read_text(encoding="utf-8-sig")
    if args.reference.is_dir():
        features=json.loads(next((ROOT/'wuxi_campus_ref_v5/osm').glob('*.geojson')).read_text(encoding='utf8'))['features']
        for f in features:
            props=f['properties']
            props.update(osm_id=int(f['id'].split('/')[-1]),kind=next((key for key in ['building','highway','waterway','natural'] if key in props),'other'))
        plan=Image.open(next(args.reference.glob('01*')))
    else:
      with zipfile.ZipFile(args.reference) as archive:
        features = json.loads(archive.read(next(p for p in archive.namelist() if p.endswith(".geojson"))))["features"]
        plan = Image.open(io.BytesIO(archive.read(next(p for p in archive.namelist() if "/01_" in p))))
    roads = road_geometry(html, {f["properties"]["osm_id"]: f for f in features})
    source,buildings,registered_lake,boundary=prepare(html,{f["properties"]["osm_id"]: f for f in features},plan)
    html=replace_once(html,source,json.dumps(buildings,ensure_ascii=False))
    html=re.sub(r'v=\[\[[^;]*?\]\],y=',lambda m:'v='+json.dumps(boundary)+',y=',html,count=1)
    surface, canopy = landscape_layers(plan)
    surface=base64.b64encode(register(ROOT/'wuxi_campus_ref',base64.b64decode(surface),buildings)).decode()
    from scripts.campus_roads import generate
    generate()
    detail = (ROOT/"src/campus-detail.js").read_text(encoding="utf8")
    html = replace_once(html, "function ed(", detail+"\nfunction ed(")
    lake=registered_lake
    html, count = re.subn(r'Vu=\[\[\[.*?\]\]\],Hu=', "Vu="+json.dumps([lake])+",Hu=", html, count=1)
    if count != 1:
        raise ValueError("Lake layer missing")
    def running_track(u, v, radius, straight_half):
        points = []
        for side in (1,-1):
            for step in range(25):
                a = math.pi * (step / 24 + (0 if side == 1 else 1))
                px = u + radius*math.cos(a)
                py = v + radius*math.sin(a) + side*straight_half
                points.append([round(75.9+(px-310)*1.62,2),round(-210.7-(py-432)*1.60,2)])
        return points
    west = running_track(157.5,518,25,18)
    east = running_track(555,305,27,29)
    html, count = re.subn(r'Hu=\[\[\[.*?\]\]\],Uu=\[\[\[.*?\]\]\],Wu=',
                          "Hu="+json.dumps([west])+",Uu="+json.dumps([east])+",Wu=",html,count=1)
    if count != 1:
        raise ValueError("Sports layers missing")
    html=replace_once(html,"d.minDistance=140","d.minDistance=.8")
    html=html.replace("Math.max(e.floors*Ju,4)","Math.max(e.modelHeight||e.floors*Ju,4)")
    html=html.replace("规划建设中","科教与协同创新组团")
    hook = """
    detailCampus({scene:l,renderer:r,sun:f,fill:p,water:x,ground:_,terrain:h,gardens:Wu,roads:ROADS,
      boundary:v,lake:Vu[0],tracks:[Hu[0],Uu[0]],planTrees:CANOPY,surface:'SURFACE',
      buildings:y.map((b,i)=>({...b,mesh:D[i],winding:Math.sign(b.pts.reduce((sum,[x,y],j,pts)=>{
        const next=pts[(j+1)%pts.length];return sum+x*next[1]-y*next[0];},0))}))});
    """.replace("ROADS",json.dumps(roads)).replace("CANOPY",json.dumps(canopy)).replace("SURFACE",surface)
    html = replace_once(html, "o.current.meshes=D,", hook+"o.current.meshes=D,")
    html=replace_once(html,"o.current.meshes=D,", """
    const studio=window.campusStudio.install({boundary:v,scene:l,camera:u,controls:d,renderer:r,sun:f,fill:p,buildings:y,meshes:D,lake:Vu[0],ground:_,pick:id=>s.current?.(id),fit:()=>F(true),cancel:()=>{P.on=false}});
    o.current.inspectBuilding=studio.inspectBuilding;
    o.current.meshes=D,""")
    html=replace_once(html,"if(d.update(),r.render(l,u),","if(studio.tick(e),studio.render(),")
    html=replace_once(html,"o.current.resetView=()=>F(!0)","o.current.resetView=studio.reset")
    html=replace_once(html,"ce?u.updateProjectionMatrix():F(!1)","u.updateProjectionMatrix()")
    html=replace_once(html,"ee.length&&!(R++&1)","ee.length&&!document.documentElement.classList.contains('hide-labels')&&!(R++%5)")
    html=replace_once(html,"e&&m.current?.flyTo?.(e.c,300,240)","e&&m.current?.inspectBuilding?.(e.i)")
    html=replace_once(html,'r.domElement.addEventListener(`pointerup`,oe),','')
    html=replace_once(html,'if(e.buttons)return;let t=ie','if(e.buttons||performance.now()-reHover<80)return;reHover=performance.now();let t=ie')
    html=replace_once(html,'ne=0,re=0,ie=', 'ne=0,re=0,reHover=0,ie=')
    html=html.replace("` 层 · 占地 `","` 层（估算） · 占地约 `").replace("children:[`OSM #`,g.osm]","children:[g.osm?`OSM #`:`总平面图补绘`,g.osm]")
    html = replace_once(html,"<title>无锡学院 · 校园地图</title>","<title>无锡学院 · 三维校园沙盘</title>")
    html=html.replace('<body>','<body style="background:#000"><script>document.documentElement.classList.add("opening")</script>')
    ui = (ROOT/"src/interface.html").read_text(encoding="utf8")
    ui+='<script>campusStudio.boot('+json.dumps(boundary)+','+json.dumps(lake)+')</script>'
    html=html.replace('<script type="module" crossorigin>', '<script type="module" crossorigin>await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(done,100))));')
    html = replace_once(html,"</body>",ui+"\n</body>")
    html=html.replace('</head>','<!-- APP_SCRIPT -->\n</head>')
    output=ROOT/'.build';output.mkdir(exist_ok=True)
    (output/'shell.html').write_text(html,encoding='utf8')


if __name__ == "__main__":
    main()
