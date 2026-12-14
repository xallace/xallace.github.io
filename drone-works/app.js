/* JM35 Drone Works · interactive factory (Walter Lehn).
   Needs: vendor/three/three-r160.js (THREE, OrbitControls, RoundedBoxGeometry),
   models/jm35-cad.js (window.JM35_CAD), model.js (window.DroneWorksModel). */

// JM35 | Standalone browser scene. Simulation clock and plant coordinates.
(() => {
'use strict';
const M = window.DroneWorksModel; // plant rules, tested in tests/verify.mjs
const byId = id => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const mix = (a, b, t) => a + (b - a) * t;
const mod = (value, length = 1) => ((value % length) + length) % length;
const pad = (value, size = 2) => String(value).padStart(size, '0');
function ease(start, end, value) {
    const t = clamp((value - start) / (end - start));
    return t * t * (3 - 2 * t);
}
function windowed(t, a, b, c, d) {
    return ease(a, b, t) - ease(c, d, t);
}
const PI = Math.PI, HALF = PI * .5, TURN = PI * 2;
const AXIS_Y = V(0, 1, 0);
const CYCLE = 9.6;
const QC_TIME = M.QC_TIME, SEALED = .772;
const REROUTE_Z = -1.12;
const jobId = n => 'JM-' + pad(n + 1, 4);
const INITIAL = M.INITIAL;
const RELEASE = M.RELEASE;
const DROP = M.DROP;
const LINE_Z = .86;
const X = [-10.10, -6.10, -2.22, 1.30, 4.57, 7.18];
const PALLET_X = 7.83, PALLET_Z = 3.12;
const AISLE_X = 10.75, RACK_Z = -5.34, EXIT_Z = 5.28;
const LOOP = { midX: -3.70, midZ: 4.23, halfRun: 5.45, r: 1.01 };
const BELT = .90, FIXTURE = .993;
const BOX_W = 1.035, BOX_D = .86, BOX_H = .405, TAPE_END = .143;
const PALETTE = {
    dark:0x111c2a, ink:0x202f3e, iron:0x364759, edge:0x53687c,
    steel:0x8fa6b8, alu:0xb9c8d3, pale:0xd4e0e7, white:0xeff4f5,
    blue:0x277baa, marine:0x215071, ocean:0x156f81, turquoise:0x13b8b3,
    mint:0x62e7dc, lime:0xbef56a, gold:0xffbd34, yellow:0xffcf4e,
    orange:0xf88232, orangeDark:0xba5119, red:0xe14942, cable:0x122030,
    wheel:0x19232c, wood:0xbf8d55, woodHi:0xe2b67d, carton:0xd59454,
    tape:0xf7d38e, cream:0xf9f2db
};
const P = PALETTE;
const state = {
    seconds:0, time:INITIAL, rate:1, playing:true, mode:'auto',
    stored:0, shipped:0, routes:[], arrived:0, departures:[], lastRelease:2,
    cut:'laser', qcNext:'auto', checked:4, failed:new Set(),
    station:0, signs:true, top:false, tour:false, tourStart:0, tourSlot:0,
    product:false, spread:0, spin:false, rotate:false, rotorAngle:0,
    selected:null, savedView:null
};
const canvas = byId('world');
const stage = byId('scene');
const ctx = canvas.getContext('webgl2', {antialias:true, alpha:true, powerPreference:'high-performance'}) ||
            canvas.getContext('webgl', {antialias:true, alpha:true, powerPreference:'high-performance'});
if (!ctx) {
    showFailure('WebGL is unavailable. Enable browser hardware acceleration, then reload the page.');
    return;
}
const renderer = new THREE.WebGLRenderer({canvas, context:ctx, alpha:true, antialias:true});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.setClearColor(0, 0);
const factory = new THREE.Scene();
const showroom = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, .2, 160);
camera.position.set(6, 19, 26);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = .116;
controls.minDistance = .52;
controls.maxDistance = 100;
controls.maxPolarAngle = HALF - .037;
controls.panSpeed = .9;
controls.zoomSpeed = .94;
controls.rotateSpeed = .7;
controls.target.set(0, 1, 0);
const raycaster = new THREE.Raycaster();
const pointOnCanvas = new THREE.Vector2();
const animations = [];
const hallPermanent = group(factory);
const motion = group(factory);
const backWall = group(factory);
const sideWall = group(factory);
const exterior = group(factory);
const markShadow = () => { renderer.shadowMap.needsUpdate = true; };
function lighting(world, detail) {
    world.add(new THREE.HemisphereLight(0xedf6ff, 0x94b0cd, detail ? 1.75 : 1.55));
    const key = new THREE.DirectionalLight(0xfff3e1, detail ? 2.10 : 2.08);
    key.position.set(-8, 19, 8);
    key.castShadow = true;
    const extent = detail ? 1.06 : 16.1;
    Object.assign(key.shadow.camera, {
        left:-extent, right:extent, top:extent, bottom:-extent, near:.1, far:50
    });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.mapSize.set(detail ? 1024 : 2048, detail ? 1024 : 2048);
    key.shadow.bias = detail ? -.000012 : -.00018;
    key.shadow.normalBias = detail ? .00028 : .011;
    key.shadow.radius = 2;
    world.add(key, key.target);
    const rim = new THREE.DirectionalLight(0xb9e7ff, detail ? 1.8 : 1.12);
    rim.position.set(6, 8, -13);
    world.add(rim);
    const fill = new THREE.DirectionalLight(0xf0f7ff, detail ? .63 : .35);
    fill.position.set(2, 1, 9);
    world.add(fill);
}
lighting(factory, false);
lighting(showroom, true);

// Reusable profiles, paint and lighting. Static meshes are batched per
// module to keep the scene responsive at close range.
const geoCache = new Map();
const matCache = new Map();
const labelCache = new Map();
function geometry(key, build) {
    if (!geoCache.has(key)) geoCache.set(key, build());
    return geoCache.get(key);
}
function finish(code, kind = 'paint') {
    if (code && code.isMaterial) return code;
    const key = kind + code;
    if (!matCache.has(key)) {
        let material;
        if (kind === 'light') {
            material = new THREE.MeshBasicMaterial({color:code});
        } else {
            material = new THREE.MeshPhongMaterial({
                color:code,
                shininess:kind === 'metal' ? 58 : 30,
                specular:kind === 'metal' ? 0x54616c : 0x171c20
            });
        }
        material.userData.group = kind;
        matCache.set(key, material);
    }
    return matCache.get(key);
}
const light = color => finish(color, 'light');
const metal = color => finish(color, 'metal');
const GLOW = {
    mint:light(0x6cfff1), green:light(0xbbff65), white:light(0xe9fcff),
    orange:light(0xffaf37), blue:light(0x46c6ff), red:light(0xff5756)
};
function glass(color, opacity) {
    return new THREE.MeshPhongMaterial({color, opacity, specular:0x90c9d3, shininess:84,
        transparent:true, depthWrite:false, side:THREE.DoubleSide});
}
const smoked = glass(0x67cdd9, .19);
const darkGlass = glass(0x297587, .37);
const film = glass(0xd2f7ff, .19);
function group(parent, x = 0, y = 0, z = 0) {
    const root = new THREE.Group();
    root.position.set(x, y, z);
    if (parent) parent.add(root);
    return root;
}
function piece(parent, geo, color, x, y, z) {
    const mesh = new THREE.Mesh(geo, finish(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = !mesh.material.transparent && !mesh.material.isMeshBasicMaterial;
    mesh.receiveShadow = !mesh.material.isMeshBasicMaterial;
    if (parent) parent.add(mesh);
    return mesh;
}
function box(parent, w, h, d, x, y, z, color, radius = 0) {
    if (radius > 0) {
        const key = `r${w}/${h}/${d}/${radius}`;
        const geo = geometry(key, () => new RoundedBoxGeometry(w, h, d, 1, radius));
        return piece(parent, geo, color, x, y, z);
    }
    const mesh = piece(parent, geometry('box', () => new THREE.BoxGeometry()), color, x, y, z);
    mesh.scale.set(w, h, d);
    return mesh;
}
function cylinder(parent, r, h, x, y, z, color, axis = 'y', segments = 14, taper = 1) {
    const geo = geometry(`c${segments}/${taper}`, () => new THREE.CylinderGeometry(taper, 1, 1, segments));
    const mesh = piece(parent, geo, color, x, y, z);
    mesh.scale.set(r, h, r);
    if (axis === 'x') mesh.rotation.z = -HALF;
    if (axis === 'z') mesh.rotation.x = HALF;
    return mesh;
}
function orb(parent, x, y, z, rx, ry, rz, color, segments = 14) {
    const geo = geometry('s' + segments, () => new THREE.SphereGeometry(1, segments, 9));
    const mesh = piece(parent, geo, color, x, y, z);
    mesh.scale.set(rx, ry, rz);
    return mesh;
}
function bar(parent, from, to, width, depth, color, round = false) {
    const mid = from.clone().lerp(to, .5);
    const dir = to.clone().sub(from);
    const draw = round ? cylinder(parent, width, dir.length(), mid.x, mid.y, mid.z, color) :
        box(parent, width, dir.length(), depth, mid.x, mid.y, mid.z, color);
    draw.quaternion.setFromUnitVectors(AXIS_Y, dir.normalize());
    return draw;
}
function wire(parent, points, radius, color) {
    const path = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    return piece(parent, new THREE.TubeGeometry(path, points.length * 3, radius, 7, false), color, 0, 0, 0);
}
function rect(parent, w, h, x, y, z, color, tilt = 0, yaw = 0) {
    const plane = piece(parent, geometry('plane', () => new THREE.PlaneGeometry()), color, x, y, z);
    plane.scale.set(w, h, 1);
    plane.rotation.set(tilt, yaw, 0, 'YXZ');
    plane.castShadow = false;
    return plane;
}
function tile(parent, w, d, x, z, color, y = .006, angle = 0) {
    return rect(parent, w, d, x, y, z, color, -HALF, angle);
}
function canvasTexture(w, h, draw) {
    const surface = document.createElement('canvas');
    surface.width = w;
    surface.height = h;
    draw(surface.getContext('2d'), w, h);
    const texture = new THREE.CanvasTexture(surface);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return texture;
}
function sticker(text, aspect, fg, bg) {
    const key = [text, aspect.toFixed(1), fg, bg].join('/');
    if (!labelCache.has(key)) {
        const map = canvasTexture(Math.max(80, Math.min(1024, Math.round(100 * aspect))), 100, (c, w, h) => {
            if (bg) {
                c.fillStyle = bg;
                c.fillRect(0, 0, w, h);
            }
            c.fillStyle = fg;
            c.font = '700 74px "Iosevka Charon", monospace';
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText(text, w / 2, h * .485, w * .91);
        });
        labelCache.set(key, new THREE.MeshBasicMaterial({
            map, transparent:!bg, alphaTest:bg ? 0 : .18, depthWrite:!!bg,
            polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2
        }));
    }
    return labelCache.get(key);
}
function sign(parent, text, w, h, x, y, z, fg = '#ecf9ff', bg = null, yaw = 0, flat = false) {
    return rect(parent, w, h, x, y, z, sticker(text, w / h, fg, bg), flat ? -HALF : 0, yaw);
}
const contactMap = canvasTexture(128, 128, (c, w, h) => {
    const gradient = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gradient.addColorStop(0, 'rgba(5,14,23,.87)');
    gradient.addColorStop(.44, 'rgba(7,13,22,.58)');
    gradient.addColorStop(.76, 'rgba(9,16,23,.17)');
    gradient.addColorStop(1, 'rgba(9,16,23,0)');
    c.fillStyle = gradient;
    c.fillRect(0, 0, w, h);
});
const contactMats = new Map();
function contact(parent, w, d, x, z, y = .013, opacity = .72) {
    if (!contactMats.has(opacity)) {
        contactMats.set(opacity, new THREE.MeshBasicMaterial({
            map:contactMap, transparent:true, opacity, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1
        }));
    }
    return tile(parent, w, d, x, z, contactMats.get(opacity), y);
}
const sharedMats = new Map();
function batchMaterial(kind) {
    if (!sharedMats.has(kind)) {
        const mat = finish(0xffffff, kind).clone();
        mat.vertexColors = true;
        mat.userData = {};
        sharedMats.set(kind, mat);
    }
    return sharedMats.get(kind);
}
function joinedGeometry(items, colorMode, useUV = false) {
    let count = 0, nidx = 0;
    for (const item of items) {
        const geo = item.geometry;
        count += geo.attributes.position.count;
        nidx += geo.index ? geo.index.count : geo.attributes.position.count;
    }
    const xyz = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const colors = colorMode ? new Float32Array(count * 3) : null;
    const uv = useUV ? new Float32Array(count * 2) : null;
    const faces = count > 65534 ? new Uint32Array(nidx) : new Uint16Array(nidx);
    let off = 0, idx = 0;
    const nm = new THREE.Matrix3();
    const point = V();
    for (const item of items) {
        const geo = item.geometry;
        const attributes = geo.attributes;
        const n = attributes.position.count;
        const matrix = item.matrix;
        const color = item.color;
        nm.getNormalMatrix(matrix);
        for (let j = 0; j < n; j++) {
            const k = (off + j) * 3;
            point.fromBufferAttribute(attributes.position, j).applyMatrix4(matrix).toArray(xyz, k);
            point.fromBufferAttribute(attributes.normal, j).applyNormalMatrix(nm).toArray(normals, k);
            if (colorMode) {
                if (attributes.color) {
                    point.fromBufferAttribute(attributes.color, j).toArray(colors, k);
                } else {
                    color.toArray(colors, k);
                }
            }
            if (uv && attributes.uv) {
                uv[(off + j) * 2] = attributes.uv.getX(j);
                uv[(off + j) * 2 + 1] = attributes.uv.getY(j);
            }
        }
        if (geo.index) {
            for (let j = 0; j < geo.index.count; j++) faces[idx++] = off + geo.index.getX(j);
        } else {
            for (let j = 0; j < n; j++) faces[idx++] = off + j;
        }
        off += n;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    if (colors) geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(faces, 1));
    geo.computeBoundingSphere();
    return geo;
}
function bake(root) {
    root.updateWorldMatrix(true, true);
    const inverse = root.matrixWorld.clone().invert();
    const batches = new Map();
    root.traverse(mesh => {
        if (!mesh.isMesh) return;
        const groupName = mesh.material.userData.group;
        const mat = groupName ? batchMaterial(groupName) : mesh.material;
        if (!batches.has(mat)) batches.set(mat, []);
        batches.get(mat).push({
            geometry:mesh.geometry, matrix:inverse.clone().multiply(mesh.matrixWorld),
            color:mesh.material.color, castShadow:mesh.castShadow, receiveShadow:mesh.receiveShadow
        });
    });
    root.clear();
    for (const [mat, items] of batches) {
        const geometry = joinedGeometry(items, mat.vertexColors, !!mat.map);
        const mesh = new THREE.Mesh(geometry, mat);
        mesh.castShadow = items.some(item => item.castShadow);
        mesh.receiveShadow = items.some(item => item.receiveShadow);
        root.add(mesh);
    }
    return root;
}
const templates = new Map();
function copyModule(parent, key, build, x = 0, y = 0, z = 0) {
    if (!templates.has(key)) {
        const source = group(null);
        build(source);
        templates.set(key, bake(source));
    }
    const instance = templates.get(key).clone(true);
    instance.position.set(x, y, z);
    parent.add(instance);
    return instance;
}
function setPosition(object, values) {
    object.position.set(...values);
    return object;
}



// Source assembly: 59 visible links, 31 reusable modules.
// Local points use 1/256 mm units. CAD Z becomes scene Y.
const data = window.JM35_CAD;
const MM = .00405;
const CAD_UP = new THREE.Matrix4().makeRotationX(-HALF);
const cadMat = new THREE.MeshPhongMaterial({
    vertexColors:true, shininess:46, specular:0x323a40, side:THREE.DoubleSide
});
const rotorKeys = ['FL', 'FR', 'RL', 'RR'];
const partNames = {
    LowerKeel:'Lower deck', ForeClamp:'Front clamp', UpperDeck:'Upper deck', RotorArm:'Carbon arm',
    CameraCheek:'Camera side plate', P1604Stator:'Motor stator', P1604Bell:'Motor bell',
    Hurricane3520A:'Propeller · type A', Hurricane3520B:'Propeller · type B', PropFastenerPair:'Propeller screws',
    ArmShoe:'TPU arm guard', MotorFastenerSet:'Motor fasteners', MidSpacerHardware:'Deck standoff',
    RearSpacerHardware:'Tail standoff', NoseCrossbar:'Camera crossbar', TailTPU:'Antenna mount',
    GPSCradle:'GPS cradle', M10180:'GPS module', CameraIsolation:'Camera isolator', O4Camera:'Camera module',
    FlywooOptics:'Wide-angle converter', GHF405AIO:'Flight controller board', O4Transmission:'Video module',
    AvionicsSpacers:'Stack spacers', SpeedyBeeELRS:'Receiver', O4Whip:'Video antenna',
    NanoDipole:'Receiver antenna', MotorLoomA:'Motor wiring A', MotorLoomB:'Motor wiring B',
    PowerPigtail:'Power lead', AvionicsLoom:'Signal harness'
};
function unpack(text, ArrayType) {
    const source = atob(text);
    const bytes = new Uint8Array(source.length);
    for (let j = 0; j < bytes.length; j++) bytes[j] = source.charCodeAt(j);
    return new ArrayType(bytes.buffer);
}
function decodeCAD(level) {
    const library = new Map();
    return data.parts.map(([key, ref, entries]) => {
        if (!library.has(ref)) {
            const subparts = data[level][ref].map(([hex, coordinates, triangles]) => {
                const xyz = unpack(coordinates, Int16Array);
                const faces = unpack(triangles, Uint16Array);
                const points = Float32Array.from(xyz, value => value / 256);
                const geo = new THREE.BufferGeometry();
                geo.setAttribute('position', new THREE.BufferAttribute(points, 3));
                geo.setIndex(new THREE.BufferAttribute(faces, 1));
                geo.computeVertexNormals();
                return {geometry:geo, matrix:new THREE.Matrix4(), color:new THREE.Color('#' + hex)};
            });
            library.set(ref, joinedGeometry(subparts, true));
        }
        const matrix = CAD_UP.clone().multiply(new THREE.Matrix4().set(...entries));
        matrix.premultiply(new THREE.Matrix4().makeTranslation(0, 1.65, 0));
        matrix.premultiply(new THREE.Matrix4().makeScale(MM, MM, MM));
        const axis = V().setFromMatrixPosition(matrix);
        const corner = rotorKeys.find(s => key.endsWith(s));
        let type = 'cap';
        if (/^(Keel|ForeClamp|Arm|Shoe)/.test(key)) type = 'frame';
        if (key === 'AIOInstalled') type = 'control';
        if (/^(MotorBolts|Stator|Bell|Wires)/.test(key)) type = 'drive';
        if (key.startsWith('Prop')) type = corner;
        return {key, ref, type, corner, axis, geometry:library.get(ref), matrix};
    });
}
const floorParts = decodeCAD('floor');
const motorAxis = {};
const cadModules = {};
for (const type of ['frame', 'control', 'drive', 'cap', ...rotorKeys]) {
    const parts = floorParts.filter(p => p.type === type);
    const geo = joinedGeometry(parts, true);
    if (rotorKeys.includes(type)) {
        const center = parts[0].axis.clone();
        center.y = 0;
        geo.translate(-center.x, 0, -center.z);
        motorAxis[type] = center;
    }
    cadModules[type] = geo;
}
function drone(parent, step) {
    const root = group(parent);
    const modules = {};
    const accepted = ['frame', 'control', 'drive', 'cap', 'FL', 'FR', 'RL', 'RR'].slice(0, [1, 2, 8, 8, 8][step]);
    for (const key of accepted) {
        const obj = piece(root, cadModules[key], cadMat, 0, 0, 0);
        if (motorAxis[key]) obj.position.copy(motorAxis[key]);
        modules[key] = obj;
    }
    return {root, modules};
}
function cadReplica(parent, partName, x, y, z, scale = 1) {
    const source = floorParts.find(item => item.key === partName);
    if (!source) return null;
    const key = 'replica-' + partName;
    const geo = geometry(key, () => joinedGeometry([source], true).center());
    const copy = piece(parent, geo, cadMat, x, y, z);
    copy.scale.setScalar(scale);
    return copy;
}

// Detail view: independently oriented rotation and explosion axes.
const modelRoot = group(showroom);
const detailedParts = [];
const highlight = cadMat.clone();
highlight.emissive.setHex(0x28665f);
const directionNames = {FL:'front left', FR:'front right', RL:'rear left', RR:'rear right'};
function explosion(part) {
    const k = part.key;
    const dx = part.corner ? (part.corner.endsWith('L') ? -1 : 1) : 0;
    const dz = part.corner ? (part.corner.startsWith('F') ? 1 : -1) : 0;
    const diagonal = (x, y, z) => V(x * dx, y, z * dz);
    if (k.startsWith('Arm')) return diagonal(.087, -.024, .07);
    if (k.startsWith('Shoe')) return diagonal(.15, -.068, .12);
    if (k.startsWith('Stator')) return diagonal(.115, .086, .086);
    if (k.startsWith('Bell')) return diagonal(.115, .156, .086);
    if (k.startsWith('MotorBolts')) return diagonal(.115, -.145, .086);
    if (k.startsWith('PropRetainers')) return diagonal(.115, .354, .086);
    if (k.startsWith('Prop')) return diagonal(.115, .265, .086);
    if (k.startsWith('MidSpacer')) return diagonal(.077, .09, .047);
    if (k.startsWith('Wires')) return diagonal(.075, .028, .065);
    const vectors = {
        KeelInstalled:[0,-.14,0], ForeClampInstalled:[0,-.063,0], DeckInstalled:[0,.303,0],
        CheekLeft:[-.105,.042,.09], CheekRight:[.105,.042,.09],
        NoseBarUpper:[0,.14,.11], NoseBarLower:[0,-.055,.11],
        TailSpacerL:[-.06,.103,-.09], TailSpacerR:[.06,.103,-.09],
        TailTPUInstalled:[0,.06,-.146], GPSCradleInstalled:[0,.326,.06], GPSInstalled:[0,.395,.06],
        CameraMountInstalled:[0,.04,.078], CameraInstalled:[0,.04,.15], WideLensInstalled:[0,.04,.213],
        AIOInstalled:[0,.05,0], AirUnitInstalled:[0,.202,0], StackSpacersInstalled:[0,.13,0],
        ELRSInstalled:[0,.005,-.058], O4AntennaInstalled:[0,.15,-.197], ELRSAntennaInstalled:[0,.01,-.215],
        PowerPigtailInstalled:[0,.221,-.068], AvionicsLoomInstalled:[.104,.092,.034]
    };
    return V(...(vectors[k] || [0, 0, 0]));
}
function prepareShowroom() {
    if (detailedParts.length) return;
    for (const part of decodeCAD('model')) {
        const geo = joinedGeometry([part], true);
        const axis = part.axis.clone();
        const rotating = /^(Prop|Bell)/.test(part.key);
        if (rotating) {
            axis.x = motorAxis[part.corner].x;
            axis.z = motorAxis[part.corner].z;
        }
        geo.translate(-axis.x, -axis.y, -axis.z);
        const mesh = piece(modelRoot, geo, cadMat, axis.x, axis.y, axis.z);
        const suffix = part.corner ? ' · ' + directionNames[part.corner] : '';
        mesh.name = partNames[part.ref] + suffix;
        const handed = part.corner === 'FL' || part.corner === 'RR' ? 1 : -1;
        mesh.userData = {rest:axis, delta:explosion(part), spin:rotating ? handed : 0};
        detailedParts.push(mesh);
    }
    modelRoot.rotation.y = -.08;
    const shadow = contact(showroom, 1.62, 1.25, -.01, .004, -.155, .64);
    shadow.renderOrder = -1;
    for (const radius of [.61, .635]) {
        const circle = piece(showroom, new THREE.RingGeometry(radius, radius + .0015, 120),
            new THREE.MeshBasicMaterial({color:0x87fdef, transparent:true, opacity:.29, side:THREE.DoubleSide}), 0, -.152, 0);
        circle.rotation.x = -HALF;
    }
    const ticks = group(showroom);
    for (let i = 0; i < 60; i++) {
        const angle = i * TURN / 60;
        tile(ticks, .0022, i % 5 === 0 ? .026 : .009, .65 * Math.sin(angle), .65 * Math.cos(angle),
            light(i % 5 === 0 ? 0x6ba1ac : 0x556a80), -.152, angle);
    }
    bake(ticks);
}
function animateDetail(dt) {
    if (state.spin) state.rotorAngle = mod(state.rotorAngle + dt * 8, TURN);
    for (const mesh of detailedParts) {
        const meta = mesh.userData;
        mesh.position.copy(meta.rest).addScaledVector(meta.delta, state.spread);
        mesh.rotation.y = state.rotorAngle * meta.spin;
    }
}



// Equipment and architectural components
const hazardMap = canvasTexture(512, 64, (c, w, h) => {
    c.fillStyle = '#18232b';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffc34a';
    for (let x = -80; x < w; x += 64) {
        c.beginPath();
        c.moveTo(x, h);
        c.lineTo(x + 32, h);
        c.lineTo(x + 64, 0);
        c.lineTo(x + 32, 0);
        c.closePath();
        c.fill();
    }
});
const stripes = new THREE.MeshBasicMaterial({map:hazardMap, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2});
const printedLabel = new THREE.MeshBasicMaterial({map:canvasTexture(256, 156, (c, w, h) => {
    c.fillStyle = '#faf8ea';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#18202b';
    c.font = '700 40px "Iosevka Charon", monospace';
    c.fillText('JM35', 14, 48);
    c.fillRect(150, 16, 85, 8);
    c.fillRect(150, 31, 64, 5);
    c.fillRect(150, 44, 78, 4);
    for (let i = 0; i < 40; i++) c.fillRect(14 + i * 5.7, 64, 1 + (i * 7) % 4, 54);
    c.fillRect(14, 130, 103, 5);
    c.fillRect(165, 130, 69, 5);
}), polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2});
// Carton handling marks are pre-printed; the shipping barcode is not.
const cartonPrint = new THREE.MeshBasicMaterial({map:canvasTexture(430, 192, (c,w,h) => {
    c.fillStyle = '#69432b';
    c.lineWidth = 8;
    c.strokeStyle = '#69432b';
    c.lineJoin = 'round';
    c.strokeRect(9, 9, w - 18, h - 18);
    for (const x of [49, 101]) {
        c.fillRect(x - 8, 69, 16, 74);
        c.beginPath();
        c.moveTo(x - 23, 78);
        c.lineTo(x, 36);
        c.lineTo(x + 23, 78);
        c.closePath();
        c.fill();
    }
    c.fillRect(27,149,96,8);
    c.fillRect(147,10,6,172);
    c.font = '700 46px "Iosevka Charon", monospace';
    c.fillText('FRAGILE', 175, 90, 222);
    c.font = '700 29px "Iosevka Charon", monospace';
    c.fillText('ELECTRONICS', 177, 138, 214);
}), transparent:true, alphaTest:.35, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2});
const screenMat = new THREE.MeshBasicMaterial({map:canvasTexture(480, 314, (c, w, h) => {
    c.fillStyle = '#0a1c2e';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1a3a52';
    c.fillRect(0, 0, w, 51);
    c.fillStyle = '#82e7ea';
    c.font = '700 25px "Iosevka Charon", monospace';
    c.fillText('JM35   /   LINE  01', 18, 37);
    c.fillStyle = '#c3f85a';
    c.fillRect(385, 15, 72, 21);
    c.lineWidth = 2;
    c.strokeStyle = '#27415b';
    for (let j = 0; j < 7; j++) {
        c.beginPath();
        c.moveTo(26, 78 + 26 * j);
        c.lineTo(300, 78 + 26 * j);
        c.stroke();
    }
    c.lineWidth = 4;
    c.strokeStyle = '#3ce3cb';
    c.beginPath();
    for (let k = 0; k < 270; k++) {
        c.lineTo(26 + k, 160 + Math.sin(k * .085) * 33 + Math.sin(k * .24) * 7 - k / 9);
    }
    c.stroke();
    for (let j = 0; j < 5; j++) {
        c.fillStyle = j > 2 ? '#8bbbc9' : '#acf580';
        c.fillRect(322, 81 + j * 34, 125 - j * 9, 12);
    }
    for (let k = 0; k < 5; k++) {
        c.fillStyle = k === 0 ? '#249c9d' : '#2a465e';
        c.fillRect(26 + k * 88, 260, 73, 30);
    }
}), polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2});
function monitor(parent, x, y, z, yaw = 0, size = 1) {
    const panel = group(parent, x, y, z);
    panel.rotation.y = yaw;
    panel.scale.setScalar(size);
    cylinder(panel, .045, .51, 0, -.28, -.042, P.iron);
    box(panel, .52, .355, .084, 0, 0, -.002, P.dark, .017);
    rect(panel, .481, .312, 0, 0, .049, screenMat);
    box(panel, .42, .035, .164, 0, -.215, .05, P.iron);
    for (let i = 0; i < 4; i++) {
        cylinder(panel, .024, .012, -.147 + i * .093, -.195, .054, i === 3 ? P.red : P.steel);
    }
}
function stacklight(parent, x, y, z) {
    const post = group(parent, x, y, z);
    cylinder(post, .05, .24, 0, .12, 0, P.iron);
    cylinder(post, .098, .08, 0, .25, 0, P.dark);
    const colors = [GLOW.green, 0x815c2b, 0x884346];
    for (const [i, color] of colors.entries()) {
        cylinder(post, .077, .116, 0, .347 + i * .124, 0, color);
        cylinder(post, .08, .014, 0, .403 + i * .124, 0, P.ink);
    }
    cylinder(post, .079, .031, 0, .669, 0, P.iron);
}
function crate(parent, w, h, d, x, y, z, color = P.blue, filled = true) {
    const bin = group(parent, x, y, z);
    box(bin, w * .94, h * .22, d * .93, 0, h * .13, 0, P.iron);
    for (const side of [-1, 1]) {
        box(bin, w, h * .92, .036, 0, h * .53, side * d * .48, color);
        box(bin, .034, h * .92, d, side * w * .48, h * .53, 0, color);
        box(bin, w + .035, .045, .055, 0, h, side * d * .48, color);
        box(bin, .055, .045, d + .03, side * w * .48, h, 0, color);
        box(bin, w * .27, h * .13, .028, 0, h * .72, side * (d * .5 + .007), P.dark);
    }
    for (const k of [-.38, -.27, .27, .38]) {
        box(bin, .03, h * .83, .027, w * k, h * .54, d * .5, color);
    }
    rect(bin, w * .23, h * .26, 0, h * .36, d * .5 + .024, printedLabel);
    if (filled) {
        box(bin, w * .87, .08, d * .85, 0, h * .75, 0, P.steel);
        for (let j = -1; j <= 1; j++) {
            box(bin, w * .15, .086, d * .68, j * w * .26, h * .85, 0, P.ink);
        }
    }
    return bin;
}
function pallet(parent, x, y, z) {
    return copyModule(parent, 'ep', p => {
        for (const offset of [-.90, 0, .90]) {
            box(p, .22, .046, 1.09, offset, .023, 0, P.wood);
            for (const row of [-.425, 0, .425]) {
                box(p, .20, .089, .184, offset, .09, row, P.woodHi);
            }
            box(p, .22, .035, 1.09, offset, .143, 0, P.wood);
        }
        for (let k = -2; k <= 2; k++) {
            box(p, 2.23, .041, .19, 0, .180, k * .223, k % 2 ? P.wood : P.woodHi);
        }
    }, x, y, z);
}
function carton(parent, x, y, z) {
    return copyModule(parent, 'carton', root => {
        box(root, BOX_W, BOX_H, BOX_D, 0, BOX_H / 2, 0, P.carton, .012);
        for (const side of [-1, 1]) {
            box(root, .101, TAPE_END, .005, 0, BOX_H - TAPE_END / 2, side * (BOX_D / 2 + .001), P.tape);
            box(root, .005, .026, BOX_D - .02, side * BOX_W / 2, .074, 0, P.orangeDark);
            sign(root, 'DRONE WORKS', .458, .082, side * (BOX_W * .5 + .006), .232, 0, '#684329', null, side * HALF);
        }
        box(root, .102, .005, BOX_D, 0, BOX_H + .001, 0, P.tape);
        tile(root, .26, .17, .266, -.17, printedLabel, BOX_H + .006);
        rect(root, .246, .11, -.285, .222, .436, cartonPrint);
        sign(root, 'JM35', .273, .104, .271, .222, .436, '#59412c');
        return root;
    }, x, y, z);
}
function loadedPallet(parent, x, y, z, layers = 2) {
    return copyModule(parent, 'loaded-' + layers, root => {
        pallet(root, 0, 0, 0);
        // Simplified cartons for the distant storage shelves.
        for (let layer = 0; layer < layers; layer++) {
            for (const side of [-1, 1]) {
                const a = .53 * side;
                const b = .2 + BOX_H * (layer + .5);
                box(root, BOX_W, BOX_H - .004, BOX_D, a, b, 0, layer % 2 ? 0xc38950 : 0xd19a5f);
                box(root, .08, BOX_H - .003, BOX_D + .006, a, b, 0, P.tape);
                rect(root, .246, .11, a - .28, b + .019, .436, cartonPrint);
                sign(root, 'JM35', .273, .104, a + .27, b + .019, .436, '#59412c');
            }
        }
        for (const side of [-1, 1]) {
            box(root, .043, BOX_H * layers + .113, BOX_D + .02, .82 * side, .151 + BOX_H * layers / 2, 0, P.ocean);
        }
    }, x, y, z);
}
function guard(parent, x, z, length, angle = 0) {
    const fence = group(parent, x, 0, z);
    fence.rotation.y = angle;
    for (const end of [-1, 1]) {
        const a = end * (length * .5 - .065);
        cylinder(fence, .047, .87, a, .443, 0, P.gold);
        cylinder(fence, .10, .06, a, .034, 0, P.iron);
        cylinder(fence, .049, .116, a, .29, 0, P.ink);
    }
    for (const height of [.46, .86]) {
        cylinder(fence, .042, length - .13, 0, height, 0, P.gold, 'x');
    }
}
function deckCabinet(parent, x, y, z, width, depth, count, color = P.pale) {
    const boxGroup = group(parent, x, 0, z);
    const front = depth * .5;
    box(boxGroup, width - .1, .18, depth - .13, 0, .10, 0, P.ink);
    box(boxGroup, width, y - .205, depth, 0, (y + .135) / 2, 0, P.edge);
    box(boxGroup, width + .061, .088, depth + .052, 0, y - .044, 0, metal(P.alu));
    for (let j = 0; j < count; j++) {
        const a = -width * .5 + (j + .5) * width / count;
        box(boxGroup, width / count - .027, y - .265, .045, a, (y + .12) * .5, front, color);
        box(boxGroup, .173, .031, .035, a, y - .216, front + .028, P.iron);
        if (j === 0) {
            for (let k = 0; k < 4; k++) {
                box(boxGroup, .26, .015, .009, a, .255 + .044 * k, front + .024, P.edge);
            }
        }
    }
    contact(boxGroup, width * 1.49, depth * 1.9, 0, .03);
    return boxGroup;
}
function floorArrow(parent, x, z, angle, color, scale = 1) {
    const arrow = group(parent, x, .012, z);
    arrow.rotation.y = angle;
    arrow.scale.setScalar(scale);
    for (const s of [-1, 1]) {
        box(arrow, .305, .003, .072, 0, 0, .094 * s, color).rotation.y = s * .73;
    }
}
function edging(parent, x, z, w, d, color, width = .046) {
    for (const s of [-1, 1]) {
        tile(parent, w, width, x, z + s * d / 2, color, .010);
        tile(parent, width, d, x + s * w / 2, z, color, .010);
    }
}
function bollard(parent, x, z) {
    cylinder(parent, .1, .86, x, .46, z, P.gold);
    cylinder(parent, .164, .096, x, .05, z, P.iron);
    for (const y of [.39, .69]) cylinder(parent, .102, .117, x, y, z, P.ink);
}



function buildHall() {
    const floor = group(hallPermanent);
    const W = 26.2, D = 14;
    box(floor, W + .08, .4, D + .08, 0, -.28, 0, P.dark, .09);
    box(floor, W, .16, D, 0, -.09, 0, P.edge, .037);
    const floorTexture = canvasTexture(1024, 1024, (c, w, h) => {
        c.fillStyle = '#647482';
        c.fillRect(0, 0, w, h);
        let seed = 3562;
        const random = () => {
            seed = (1664525 * seed + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 3; col++) {
                c.fillStyle = `rgba(160,185,198,${.1 * random()})`;
                c.fillRect(col * w / 3, row * h / 3, w / 3, h / 3);
                c.strokeStyle = '#506270';
                c.lineWidth = 1.35;
                c.strokeRect(col * w / 3, row * h / 3, w / 3, h / 3);
            }
        }
        const pixels = c.getImageData(0, 0, w, h);
        for (let i = 0; i < pixels.data.length; i += 4) {
            const delta = (random() - .5) * 11;
            for (let j = 0; j < 3; j++) pixels.data[i + j] += delta;
        }
        c.putImageData(pixels, 0, 0);
    });
    floorTexture.wrapS = floorTexture.wrapT = THREE.RepeatWrapping;
    floorTexture.repeat.set(4.365, 2.333);
    const ground = new THREE.MeshPhongMaterial({map:floorTexture, specular:0x263039, shininess:17});
    tile(floor, W - .036, D - .036, 0, 0, ground, 0);
    // Foundation, recessed rails and aisle markings.
    for (const side of [-1, 1]) {
        box(floor, W + .02, .05, .053, 0, -.06, side * (D / 2 + .008), metal(P.steel));
        box(floor, .053, .05, D + .02, side * (W / 2 + .008), -.06, 0, metal(P.steel));
        for (let j = -5; j <= 5; j++) {
            box(floor, 1.86, .029, .022, j * 2.31, -.235, side * (D / 2 + .039), j % 3 === 0 ? GLOW.mint : P.iron);
        }
    }
    tile(floor, 20.65, 4.075, -1.76, -.07, 0x81929f, .005);
    edging(floor, -1.76, -.07, 20.65, 4.075, 0xbcccd2);
    for (let j = 0; j < 6; j++) {
        const x = X[j];
        const zoneWidth = j < 2 ? 3.62 : j === 2 ? 3.36 : j === 5 ? 2.1 : 2.94;
        for (const side of [-1, 1]) {
            tile(floor, .36, .043, x + side * (zoneWidth / 2 - .18), 1.8, P.white, .010);
            tile(floor, .043, .28, x + side * zoneWidth / 2, 1.68, P.white, .010);
        }
    }
    tile(floor, 7.045, 1.54, 7.5025, PALLET_Z, P.edge, .005);
    tile(floor, 2.63, 9.74, AISLE_X, .77, P.edge, .0052);
    tile(floor, 2.13, 2.33, 11.99, EXIT_Z, P.edge, .0054);
    for (const side of [-1, 1]) {
        tile(floor, 5.46, .064, 6.71, PALLET_Z + side * .77, P.gold, .011);
        tile(floor, .064, side === -1 ? 6.23 : 8.3, AISLE_X + side * 1.326, side === -1 ? -.765 : -.09, P.gold, .011);
    }
    for (let k = 0; k < 8; k++) {
        tile(floor, .056, .28, AISLE_X, 1.82 - k * .83, P.alu, .0105);
    }
    floorArrow(floor, AISLE_X, 1.74, HALF, P.gold, 1.45);
    floorArrow(floor, AISLE_X, -2.53, HALF, P.gold, 1.45);
    floorArrow(floor, 11.62, EXIT_Z, 0, P.gold, 1.55);
    for (let i = -11; i < 11; i++) {
        if (i === -2 || i === -1 || i === 0) continue;
        tile(floor, .26, .035, i * 1.12, 6.56, P.alu, .010);
    }
    sign(floor, 'HALL  01', 2.4, .42, -.99, .014, 6.49, '#dae7e8', null, 0, true);
    // Two-way supply loop for mobile robots (geometry shared via LOOP with buildFeederTraffic).
    const { midX: loopMidX, midZ: loopMidZ, halfRun, r: loopR } = LOOP;
    for (const side of [-1, 1]) {
        tile(floor, halfRun * 2, 1.34, loopMidX, loopMidZ + side * loopR, 0x425662, .005);
        for (const r of [.34, 1.68]) {
            tile(floor, halfRun * 2, .045, loopMidX, loopMidZ + side * r, 0x65beba, .010);
        }
        const centerX = loopMidX + side * halfRun;
        function turn(r1, r2, color, height) {
            const shape = new THREE.RingGeometry(r1, r2, 36, 1, side > 0 ? -HALF : HALF, PI);
            piece(floor, shape, color, centerX, height, loopMidZ).rotation.x = -HALF;
        }
        turn(.34, 1.68, 0x425662, .005);
        turn(.32, .36, 0x65beba, .010);
        turn(1.66, 1.70, 0x65beba, .010);
        turn(.985, 1.035, 0x7ba8ac, .0105);
        for (let j = -5; j <= 5; j++) {
            const x = loopMidX + j * 1.02, z = loopMidZ + side * loopR;
            if (j % 3) {
                tile(floor, .365, .046, x, z, 0x84aaad, .0105);
            } else {
                floorArrow(floor, x, z, side === 1 ? PI : 0, 0x91d3cd, 1.45);
            }
        }
    }
    sign(floor, 'MATERIAL FLOW', 3.08, .36, loopMidX, .014, loopMidZ + .01, '#cee5e6', null, 0, true);
    for (const side of [-1, 1]) {
        tile(floor, 2.05, .136, loopMidX + side * 3.95, loopMidZ, stripes, .014);
    }
    edging(floor, 6.78, -5.27, 11.18, 2.4, P.gold, .068);
    tile(floor, 8.05, .13, 5.24, -3.89, stripes, .013);
    sign(floor, 'BUFFER ZONE', 2.09, .32, 6.76, .015, -3.3, '#e5eff6', null, 0, true);
    bake(floor);

    const back = group(backWall);
    box(back, 26.14, 4.73, .18, 0, 2.37, -6.91, 0x8395a8);
    box(back, 26.16, .68, .23, 0, .35, -6.83, P.iron);
    box(back, 26.15, .16, .31, 0, .73, -6.82, P.ocean);
    box(back, 26.24, .27, .34, 0, 4.81, -6.85, P.iron);
    box(back, 26.26, .058, .05, 0, 4.96, -6.73, metal(P.alu));
    const daylight = new THREE.MeshBasicMaterial({map:canvasTexture(256, 128, (c, w, h) => {
        const sky = c.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#527899');
        sky.addColorStop(.54, '#81b1cb');
        sky.addColorStop(1, '#c1dbe1');
        c.fillStyle = sky;
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#ecffff27';
        c.beginPath();
        c.moveTo(52, 0);
        c.lineTo(138, 0);
        c.lineTo(70, h);
        c.lineTo(-16, h);
        c.fill();
    }), polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2});
    for (let j = 0; j < 8; j++) {
        const x = -11.375 + 3.25 * j;
        box(back, 3.05, 1.47, .072, x, 3.718, -6.775, P.ink);
        for (const s of [-1, 1]) {
            rect(back, 1.42, 1.325, x + .738 * s, 3.723, -6.727, daylight);
        }
        box(back, 3.04, .036, .078, x, 3.566, -6.704, P.iron);
        box(back, 3.06, .13, .16, x, 2.944, -6.702, P.edge);
        for (let index = -3; index <= 3; index++) {
            box(back, .026, 1.997, .026, x + .375 * index, 1.81, -6.808, 0x718393);
        }
        box(back, 2.52, .089, .17, x, 4.586, -6.51, P.steel);
        box(back, 2.38, .046, .154, x, 4.574, -6.421, GLOW.white);
    }
    for (let i = 0; i <= 8; i++) {
        const x = -13 + 3.25 * i;
        box(back, .13, 4.91, .27, x, 2.455, -6.63, P.iron);
        box(back, .205, 4.90, .05, x, 2.45, -6.484, P.edge);
        box(back, .34, .3, .46, x, .15, -6.601, P.ink);
        box(back, .29, .154, .46, x, 4.748, -6.601, P.ink);
    }
    for (let j = 0; j < 2; j++) {
        cylinder(back, .062, 13.44, -6.23, 2.64 + j * .151, -6.345, j ? P.orange : metal(P.alu), 'x');
        cylinder(back, .064, 2.16, -12.58 + j * .188, 1.52, -6.345, j ? P.orange : metal(P.alu));
    }
    sign(back, 'JM35    /    PLANT  01', 5.54, .82, -6.54, 2.031, -6.32, '#eef7f6', '#203447');
    bake(back);

    // Hide the tall wall when viewing the factory from behind.
    const left = group(sideWall);
    box(left, .18, 4.14, 6.32, -12.99, 2.07, -3.53, 0x8194a7);
    box(left, .38, .17, 6.69, -12.91, 4.23, -3.61, P.ink);
    for (const z of [-6.61, -3.58, -.52]) {
        box(left, .28, 4.295, .21, -12.78, 2.147, z, P.iron);
        box(left, .32, 1.02, .238, -12.78, .51, z, P.gold);
    }
    for (const z of [-5.13, -2.1]) {
        box(left, .12, 1.34, 2.64, -12.83, 3.12, z, P.ink);
        rect(left, 2.54, 1.22, -12.758, 3.12, z, daylight, 0, HALF);
        box(left, .104, 1.30, .053, -12.75, 3.12, z, P.iron);
        box(left, .102, .046, 2.56, -12.75, 3.12, z, P.iron);
    }
    bake(left);
    const beam = group(backWall);
    for (const x of [-11.84, .16]) {
        box(beam, .186, 3.88, .19, x, 1.94, -3.39, P.iron);
        box(beam, .32, .69, .33, x, .346, -3.39, P.gold);
        bar(beam, V(x, 4, -3.4), V(x, 4.73, -6.5), .124, .138, P.edge);
        bar(beam, V(x, 3.41, -3.4), V(x, 4.17, -4.25), .061, .055, P.steel);
    }
    box(beam, 12.66, .214, .19, -5.84, 4.03, -3.39, P.gold);
    box(beam, 12.66, .062, .32, -5.84, 3.89, -3.39, P.orangeDark);
    box(beam, 12.74, .068, .33, -5.84, 4.154, -3.39, P.yellow);
    for (const x of [-11.13, -.53]) {
        rect(beam, 1.089, .139, x, 4.03, -3.279, stripes);
    }
    sign(beam, 'JM35    ·    ASSEMBLY', 3.38, .192, -5.84, 4.025, -3.279, '#3b301f');
    bake(beam);
    const trolley = group(motion, -8, 3.75, -3.39);
    box(trolley, .72, .33, .38, 0, 0, 0, P.gold, .048);
    box(trolley, .39, .18, .43, 0, -.145, 0, P.iron);
    for (const side of [-1, 1]) {
        cylinder(trolley, .081, .45, side * .269, .10, 0, P.dark, 'z');
        cylinder(trolley, .014, .43, side * .115, -.428, 0, P.ink);
    }
    box(trolley, .356, .156, .256, 0, -.702, 0, P.gold, .03);
    rect(trolley, .319, .094, 0, -.707, .136, stripes);
    bake(trolley);
    animations.push((u, t) => {
        trolley.position.x = -5.83 + 4.41 * Math.sin(t * .72);
        trolley.visible = backWall.visible;
    });
}

function buildBackline() {
    // Additive manufacturing cells, parts cabinets and motor stock.
    for (let j = 0; j < 3; j++) {
        const x = -10.57 + j * 1.927;
        const z = -4.91;
        const cell = group(hallPermanent, x, 0, z);
        deckCabinet(cell, 0, .9, 0, 1.78, 1.62, 2);
        box(cell, 1.69, 1.5, .139, 0, 1.64, -.723, P.iron);
        for (const s of [-1, 1]) {
            box(cell, .135, 1.47, 1.51, .798 * s, 1.632, .025, P.pale);
            box(cell, .082, 1.52, .062, .698 * s, 1.663, .806, P.ink);
            cylinder(cell, .041, 1.23, .595 * s, 1.615, -.59, metal(P.steel));
        }
        box(cell, 1.805, .206, 1.689, 0, 2.422, 0, P.iron);
        box(cell, 1.45, .046, .121, 0, 2.292, .609, GLOW.white);
        box(cell, 1.22, .089, 1.12, 0, 1.135, .014, P.dark);
        box(cell, 1.13, .044, 1.009, 0, 1.2, .014, P.steel);
        box(cell, 1.35, 1.24, .024, 0, 1.655, .799, smoked);
        sign(cell, '3D  /  0' + (1 + j), .84, .159, 0, 2.42, .856);
        cylinder(cell, .234, .28, .451, 2.775, 0, j % 2 ? P.turquoise : P.orange, 'x', 20);
        for (const side of [-1, 1]) {
            cylinder(cell, .281, .042, .451 + side * .16, 2.775, 0, P.ink, 'x', 20);
        }
        wire(cell, [V(.427, 2.8, .01), V(.255, 3.13, .01), V(-.239, 3.07, .01), V(-.331, 2.49, .01)], .017, P.dark);
        for (let n = -1; n <= 1; n++) {
            cylinder(cell, .14, .154, n * .327, 1.306, .27, j % 2 ? P.turquoise : P.orange, 'y', 8);
        }
        bake(cell);
        const printhead = group(motion, x, 1.66, z + .27);
        box(printhead, .261, .274, .227, 0, 0, 0, P.ink, .03);
        box(printhead, .209, .036, .244, 0, .043, 0, GLOW.mint);
        cylinder(printhead, .026, .127, 0, -.2, 0, P.gold, 'y', 10, 2.3);
        bake(printhead);
        animations.push((u, t) => {
            printhead.position.x = x + Math.sin(t * 9 + j * 1.1) * .417;
            printhead.position.z = z + .21 + .09 * Math.cos(t * 17 + j);
        });
    }
    const rear = group(hallPermanent);
    deckCabinet(rear, -3.136, .93, -5.22, 4.45, 1.13, 6, P.steel);
    for (let j = 0; j < 3; j++) {
        const x = -4.75 + 1.595 * j;
        box(rear, .088, 1.23, .088, x, 1.54, -5.73, P.ink);
        box(rear, 1.51, .056, .39, x + .226, 2.11, -5.557, P.alu);
        box(rear, 1.36, .034, .09, x + .226, 2.063, -5.381, GLOW.white);
        crate(rear, .568, .274, .54, x + .22, .945, -5.19, j % 2 ? P.orange : P.ocean);
        monitor(rear, x - .217, 1.614, -5.439, .26, .91);
    }
    for (let j = 0; j < 2; j++) {
        const x = -.528 + .723 * j;
        box(rear, .68, 2.02, .796, x, 1.01, -5.91, P.alu);
        box(rear, .63, 1.89, .05, x, 1.02, -5.494, P.pale);
        box(rear, .052, .309, .08, x + .22, 1.1, -5.45, P.edge);
        for (let k = 0; k < 6; k++) {
            box(rear, .393, .019, .066, x, .38 + k * .051, -5.48, P.edge);
        }
    }
    for (const x of [-8.36, -5.64, -2.91]) guard(rear, x, -2.94, 2.56);
    for (const x of [-11.85, -.006]) guard(rear, x, -2.29, 1.46, HALF);
    bake(rear);
    for (let i = 0; i < 2; i++) {
        const shelf = group(hallPermanent, -12.04, 0, 3.014 + i * 1.58);
        for (const side of [-1, 1]) {
            for (const edge of [-1, 1]) {
                box(shelf, .073, 1.881, .066, side * .527, .94, edge * .691, P.ink);
            }
        }
        for (let j = 0; j < 3; j++) {
            box(shelf, 1.09, .065, 1.41, 0, .186 + j * .618, 0, P.steel);
            for (const s of [-1, 1]) {
                crate(shelf, .766, .309, .545, 0, .229 + j * .618, s * .33, j === 1 ? P.ocean : P.blue);
            }
        }
        contact(shelf, 1.9, 2.42, 0, 0);
        bake(shelf);
    }
}



// Two-link inverse kinematics keeps the fingers on the handle.
function solveArm(start, end, lengthA, lengthB, pole) {
    const axis = end.clone().sub(start);
    const reach = clamp(axis.length(), Math.abs(lengthA - lengthB) + .001, lengthA + lengthB - .001);
    axis.normalize();
    const along = (lengthA ** 2 - lengthB ** 2 + reach ** 2) / (2 * reach);
    const height = Math.sqrt(Math.max(0, lengthA ** 2 - along ** 2));
    const elbow = pole.clone().addScaledVector(axis, -axis.dot(pole));
    elbow.normalize().multiplyScalar(height);
    return elbow.add(start).addScaledVector(axis, along);
}
function placeLink(segment, start, end, referenceLength) {
    const axis = end.clone().sub(start);
    segment.position.copy(start);
    segment.scale.y = axis.length() / referenceLength;
    segment.quaternion.setFromUnitVectors(AXIS_Y, axis.normalize());
}
function bodyJoint(parent, x, y, z, radius, axis, color) {
    cylinder(parent, radius, radius * 1.72, x, y, z, P.dark, axis, 18);
    for (const side of [-1, 1]) {
        const dx = axis === 'x' ? side * radius : 0;
        const dz = axis === 'z' ? side * radius : 0;
        cylinder(parent, radius * .74, radius * .17, x + dx * .88, y, z + dz * .88, color, axis, 18);
        cylinder(parent, radius * .38, radius * .182, x + dx * .943, y, z + dz * .943, P.iron, axis, 12);
    }
}
function humanoid(x, z, number, accent = P.turquoise, elbowPoles = {}) {
    const base = group(motion, x, 0, z);
    const body = group(base);
    const ceramic = P.white;
    const face = 0x101b2a;
    const chrome = metal(P.steel);
    const shoulderHeight = 1.563;
    const L1 = .529, L2 = .51;
    contact(body, 1.04, .819, .014, .006);
    for (const side of [-1, 1]) {
        const fx = side * .233;
        const fz = side * .112;
        const foot = group(body, fx, 0, fz);
        foot.rotation.y = side * .142;
        box(foot, .191, .063, .341, 0, .043, .054, P.dark, .022);
        box(foot, .187, .097, .301, 0, .102, .059, ceramic, .035);
        box(foot, .178, .022, .071, 0, .117, .182, P.iron, .009);
        bodyJoint(foot, 0, .176, -.016, .074, 'x', P.steel);
        const knee = V(side * .202, .562, .098 + fz * .52);
        const hip = V(side * .14, .958, -.025);
        const ankle = V(fx, .17, fz);
        bar(body, ankle, knee, .139, .146, P.ink);
        bar(body, ankle.clone().lerp(knee, .18), ankle.clone().lerp(knee, .86), .175, .181, ceramic);
        bodyJoint(body, knee.x, knee.y, knee.z, .092, 'x', accent);
        bar(body, hip, knee, .162, .158, P.dark);
        const thighPart = group(body);
        box(thighPart, .204, .264, .212, 0, .213, 0, ceramic, .047);
        box(thighPart, .126, .085, .035, 0, .257, .107, P.alu, .012);
        placeLink(thighPart, knee, hip, .423);
        cylinder(body, .117, .177, side * .145, .948, -.037, P.ink, 'x');
    }
    box(body, .417, .162, .283, 0, .978, -.015, ceramic, .057);
    cylinder(body, .136, .136, 0, 1.109, .002, face, 'y', 18);
    for (let j = 0; j < 3; j++) {
        cylinder(body, .146, .02, 0, 1.069 + j * .041, .002, P.iron, 'y', 18);
    }
    const chest = group(body, 0, 1.391, .042);
    chest.rotation.x = .107;
    box(chest, .408, .437, .275, 0, 0, 0, ceramic, .092);
    box(chest, .488, .254, .30, 0, .081, 0, ceramic, .083);
    box(chest, .336, .328, .121, 0, .028, -.139, P.iron, .05);
    box(chest, .231, .087, .032, 0, .079, .15, P.ink, .015);
    box(chest, .169, .017, .008, 0, .099, .168, GLOW.mint);
    box(chest, .071, .017, .008, -.048, .061, .168, accent);
    sign(chest, 'H–' + pad(number), .174, .078, 0, -.075, .141, '#33495c');
    cylinder(body, .088, .154, 0, 1.651, .08, face);
    for (const side of [-1, 1]) {
        orb(body, side * .289, shoulderHeight, .087, .124, .126, .124, P.dark);
        bodyJoint(body, side * .311, shoulderHeight, .079, .118, 'x', accent);
    }
    bake(body);
    const head = group(base, 0, 1.825, .105);
    box(head, .333, .335, .326, 0, 0, -.003, ceramic, .097);
    box(head, .309, .183, .136, 0, -.01, .121, face, .069);
    box(head, .22, .028, .038, 0, .007, .175, GLOW.mint, .013);
    for (const side of [-1, 1]) {
        cylinder(head, .083, .048, .156 * side, -.009, .017, P.dark, 'x', 18);
        cylinder(head, .071, .041, .181 * side, -.009, .017, ceramic, 'x', 18);
        cylinder(head, .042, .011, .206 * side, -.009, .017, accent, 'x', 18);
        box(head, .035, .031, .022, side * .083, .009, .195, GLOW.white, .009);
    }
    box(head, .139, .015, .161, 0, .164, -.013, accent, .006);
    bake(head);
    const arms = [];
    for (const side of [-1, 1]) {
        const extended = typeof elbowPoles[side] === 'function';
        const shoulder = extended ? V(side * 0.354, shoulderHeight, 0.126) : V(side * .302, shoulderHeight, .085);
        const upper = group(base);
        cylinder(upper, .068, L1, 0, L1 / 2, 0, P.ink);
        cylinder(upper, .106, L1 * .537, 0, L1 * .47, 0, ceramic, 'y', 12, .89);
        cylinder(upper, .108, .051, 0, L1 * .265, 0, accent);
        cylinder(upper, .092, .038, 0, L1 * .752, 0, chrome);
        bodyJoint(upper, 0, L1, 0, .087, 'x', P.steel);
        bake(upper);
        const lower = group(base);
        cylinder(lower, .053, L2 * .98, 0, L2 * .5, 0, P.ink);
        cylinder(lower, .092, L2 * .61, 0, L2 * .479, 0, ceramic, 'y', 12, .719);
        cylinder(lower, .096, .047, 0, L2 * .205, 0, P.iron, 'y', 12);
        cylinder(lower, .069, .048, 0, L2 * .792, 0, accent);
        cylinder(lower, .057, .029, 0, L2 * .869, 0, chrome);
        orb(lower, 0, L2, 0, .065, .065, .065, P.ink, 10);
        bake(lower);
        const hand = group(base);
        box(hand, .126, .082, .107, 0, -.038, 0, P.iron, .026);
        box(hand, .112, .053, .11, 0, -.031, .009, ceramic, .014);
        for (const edge of [-1, 1]) {
            box(hand, .026, .09, .054, .046 * edge, -.092, .015, face, .008).rotation.z = -edge * .177;
            box(hand, .03, .025, .052, .037 * edge, -.132, .022, P.steel, .007);
        }
        bake(hand);
        arms.push({side, shoulder, upper, lower, hand});
    }
    function pose(t, left, right, lookX = 0, nod = .34) {
        head.rotation.set(nod + .048 * Math.sin(t * 11 + number), lookX * .7, .04 * lookX, 'YXZ');
        for (const arm of arms) {
            const target = arm.side < 0 ? left : right;
            const wrist = V(target.x - x, target.y + .14, target.z - z);
            const guide = elbowPoles[arm.side];
            const pole = typeof guide === 'function' ? guide(target) : guide || V(arm.side * .91, -.64, -.44);
            const elbow = solveArm(arm.shoulder, wrist, L1, L2, pole);
            placeLink(arm.upper, arm.shoulder, elbow, L1);
            placeLink(arm.lower, elbow, wrist, L2);
            arm.hand.position.copy(wrist);
            arm.hand.rotation.y = .12 * lookX;
        }
    }
    return pose;
}

function palletRobot() {
    const basePosition = V(8.745, 1.238, 1.051);
    const base = group(hallPermanent, basePosition.x, 0, basePosition.z);
    contact(base, 2.15, 2.05, 0, 0);
    box(base, 1.024, .126, .986, 0, .074, 0, P.ink, .035);
    cylinder(base, .455, .45, 0, .338, 0, P.iron, 'y', 16, .862);
    cylinder(base, .437, .109, 0, .586, 0, P.orange, 'y', 20);
    cylinder(base, .389, .082, 0, .681, 0, P.dark, 'y', 20);
    for (const x of [-.42, .42]) {
        for (const z of [-.395, .395]) {
            cylinder(base, .054, .051, x, .15, z, metal(P.steel), 'y', 6);
        }
    }
    bake(base);
    const hip = group(motion, basePosition.x, 0, basePosition.z);
    cylinder(hip, .409, .144, 0, .789, 0, P.orange, 'y', 20);
    for (const side of [-1, 1]) {
        box(hip, .458, .427, .126, 0, 1.034, side * .197, P.orange, .059);
    }
    bodyJoint(hip, 0, basePosition.y, 0, .274, 'z', P.gold);
    box(hip, .268, .223, .346, -.31, .953, .002, P.ink, .036);
    bake(hip);
    function linkArm(length, lower) {
        const segment = group(motion);
        const width = lower ? .293 : .359;
        box(segment, width, length, width * .908, 0, length * .5, 0, P.orange, .066);
        for (const side of [-1, 1]) {
            box(segment, width * .467, length * .647, .033, 0, length * .492, side * width * .454, P.gold, .011);
            cylinder(segment, .041, length * .74, -width * .484, length * .52, side * .073, metal(P.steel));
        }
        if (!lower) {
            box(segment, .185, .434, .276, -.188, .51, .008, P.ink, .045);
        } else {
            box(segment, .221, .269, .379, -.035, -.153, 0, P.dark, .037);
        }
        wire(segment, [V(.05, .1, .15), V(.25, .174, .18), V(.282, .47, .145),
            V(.21, length - .4, .104), V(.177, length - .126, .13), V(.04, length, .132)], .025, P.ink);
        return bake(segment);
    }
    const upper = linkArm(1.533, false);
    const lower = linkArm(1.595, true);
    const elbowPlate = group(motion);
    bodyJoint(elbowPlate, 0, 0, 0, .245, 'z', P.orange);
    bake(elbowPlate);
    const wrist = group(motion);
    bodyJoint(wrist, 0, 0, 0, .178, 'z', P.orange);
    bake(wrist);
    const tool = group(motion);
    cylinder(tool, .092, .243, 0, .297, 0, metal(P.steel));
    cylinder(tool, .145, .071, 0, .214, 0, P.dark);
    box(tool, .688, .089, .151, 0, .151, 0, P.iron, .02);
    for (const s of [-1, 1]) {
        box(tool, .117, .066, .533, s * .256, .114, 0, P.steel, .017);
        for (const d of [-1, 1]) {
            cylinder(tool, .035, .077, s * .256, .067, d * .186, P.iron);
            cylinder(tool, .074, .037, s * .256, .024, d * .186, P.turquoise, 'y', 14, .65);
        }
    }
    bake(tool);
    return point => {
        const goal = point.clone().add(V(0, .425, 0));
        const elbow = solveArm(basePosition, goal, 1.533, 1.595, AXIS_Y);
        const dx = goal.x - basePosition.x, dz = goal.z - basePosition.z;
        const angle = Math.atan2(-dz, dx);
        hip.rotation.y = angle;
        elbowPlate.position.copy(elbow);
        elbowPlate.rotation.y = angle;
        wrist.position.copy(goal);
        wrist.rotation.y = angle;
        tool.position.copy(point);
        for (const [part, a, b] of [[upper, basePosition, elbow], [lower, elbow, goal]]) {
            const dir = b.clone().sub(a);
            const projected = dir.x * Math.cos(angle) - dir.z * Math.sin(angle);
            part.position.copy(a);
            part.rotation.set(0, angle, -Math.atan2(projected, dir.y), 'YXZ');
        }
    };
}



// Conveyor and indexed carriers. Each station takes over the preceding
// carrier at the cycle boundary. Reuse the mesh on the following cycle.
const releaseTimes = [.744, .805, .818, .715, .812];
const carriers = [];
const CARTON_Y = BELT + .016;
function buildConveyor() {
    const start = -11.54, end = 7.83, center = (start + end) / 2;
    const length = end - start;
    const body = group(hallPermanent);
    box(body, length, .275, 1.02, center, .743, LINE_Z, P.iron);
    for (const side of [-1, 1]) {
        const z = LINE_Z + .554 * side;
        box(body, length + .039, .187, .096, center, .787, z, metal(P.alu));
        box(body, length + .03, .046, .107, center, .784, z, P.ink);
        box(body, length, .045, .084, center, .877, z, P.edge);
        for (let x = start + .21; x < end; x += .518) {
            box(body, .076, .034, .116, x, .784, z, GLOW.mint);
        }
        for (let x = start + .19; x < end - .01; x += 1.362) {
            box(body, .117, .741, .124, x, .421, z - .087 * side, P.edge);
            box(body, .192, .084, .187, x, .056, z - .087 * side, P.ink);
            bar(body, V(x, .384, z - .088 * side), V(x + .282, .655, z - .088 * side), .071, .064, P.alu);
            contact(body, .63, .56, x, z - .05, .013, .55);
        }
    }
    for (let j = 0; j < 11; j++) {
        const x = start + 1.12 + j * 1.691;
        contact(body, 4.83, 2.14, x, LINE_Z - .03, .012, .52);
    }
    for (const x of X) {
        box(body, .46, .17, .125, x, .755, LINE_Z + .589, P.ink);
        sign(body, '0' + (X.indexOf(x) + 1), .24, .146, x, .757, LINE_Z + .660, '#bbfff0');
    }
    const beltMap = canvasTexture(256, 512, (c, w, h) => {
        c.fillStyle = '#303e4d';
        c.fillRect(0, 0, w, h);
        for (let i = 0; i < 12; i++) {
            const x = i * w / 12;
            c.fillStyle = '#435465';
            c.fillRect(x + 1, 0, 3, h);
            c.fillStyle = '#192b39';
            c.fillRect(x + 5, 0, 2, h);
        }
        c.strokeStyle = '#72d3d1';
        c.lineWidth = 6;
        for (const y of [51, 449]) {
            c.beginPath();
            c.moveTo(95, y - 17);
            c.lineTo(115, y);
            c.lineTo(95, y + 17);
            c.stroke();
        }
    });
    beltMap.wrapS = THREE.RepeatWrapping;
    beltMap.repeat.x = length / .843;
    const beltMaterial = new THREE.MeshPhongMaterial({map:beltMap, shininess:12, specular:0x142538});
    tile(body, length, 1.020, center, LINE_Z, beltMaterial, BELT);
    for (const x of [start, end]) cylinder(body, .131, 1.061, x, .756, LINE_Z, P.dark, 'z');
    bake(body);
    for (let i = 0; i < 5; i++) {
        const holder = group(motion, X[i], FIXTURE, LINE_Z);
        const shoe = group(holder);
        box(shoe, 1.007, .058, .848, 0, -.058, 0, P.ink, .017);
        box(shoe, .959, .035, .808, 0, -.018, 0, P.alu, .013);
        box(shoe, .901, .003, .752, 0, 0, 0, 0x9daeb8);
        for (const side of [-1, 1]) {
            box(shoe, .35, .03, .013, 0, -.047, side * .425, GLOW.mint);
            for (const edge of [-1, 1]) {
                cylinder(shoe, .026, .04, edge * .448, .015, side * .369, P.gold, 'y', 10);
            }
        }
        contact(shoe, 1.05, .88, 0, 0, .006, .51);
        bake(shoe);
        const quad = drone(holder, i);
        carriers.push({holder, shoe, ...quad});
    }
    animations.push((u, t) => {
        beltMap.offset.x = -mod(t * .55 + (Math.floor(t) + ease(.69, 1, u)) * 3.626);
        carriers.forEach((carrier, i) => {
            carrier.holder.position.x = mix(X[i], X[i + 1], ease(releaseTimes[i], 1, u));
        });
    });
}

// The projected outline is a simplified silhouette from the JM35 arm mesh.
// This is display geometry, not a machine program.
function buildPartsCell() {
    const x = X[0];
    const cell = group(hallPermanent, x, 0, 0);
    deckCabinet(cell, 0, .93, -1.018, 3.055, 1.516, 4);
    box(cell, 2.964, 1.847, .164, 0, 1.828, -1.624, P.ink);
    box(cell, 3.141, .262, 1.806, 0, 2.799, -.809, P.pale, .044);
    box(cell, 2.991, .201, .093, 0, 2.789, .108, P.ocean);
    sign(cell, '01   /   CARBON LAB', 1.96, .157, 0, 2.79, .165);
    sign(cell, 'EXTRACTION', 1.059, .155, 0, 2.235, -1.524, '#deeff9', '#24344a');
    for (let j = 0; j < 7; j++) box(cell, 1.04, .035, .08, 0, 1.752 + j * .065, -1.517, P.edge);
    for (const s of [-1, 1]) {
        const edge = s * 1.298;
        box(cell, .224, 1.837, 1.611, s * 1.404, 1.821, -.769, P.pale, .035);
        box(cell, .714, 1.392, .029, s * .954, 1.847, -.037, darkGlass);
        box(cell, .044, 1.506, .051, s * .603, 1.835, -.021, P.iron);
        box(cell, .565, .146, .618, s * .953, 1.05, -.821, P.ink);
        for (let j = 0; j < 4; j++) box(cell, .503, .022, .54, s * .953, 1.139 + j * .042, -.821, P.iron);
        box(cell, .103, 1.476, .172, edge, 1.729, -.186, P.iron);
        box(cell, .132, .185, 1.738, edge, 2.381, .473, P.alu);
        box(cell, .14, .075, 1.728, edge, 2.283, .474, P.iron);
        box(cell, .062, .699, 1.376, edge, 1.841, .506, smoked);
        rect(cell, .598, .066, s * .963, 1.154, -.009, stripes);
        box(cell, .023, .027, 1.255, edge - s * .058, 2.21, .512, GLOW.white);
    }
    // Cutting head and debris extraction are above the carrier, not in its path.
    wire(cell, [V(-1.15, 2.925, -.646), V(-1.096, 3.322, -.653), V(-.446, 3.344, -.664),
        V(-.237, 2.991, -.745)], .123, P.iron);
    monitor(cell, -.96, 1.687, .20, .38, 1.032);
    stacklight(cell, 1.178, 2.943, -.394);
    bake(cell);
    const labelA = sign(motion, 'LASER  /  CFRP', .902, .146, x, 1.486, -.026, '#ffdd99', '#1d3345');
    const labelB = sign(motion, 'CNC  /  CFRP', .902, .146, x, 1.486, -.026, '#a7faec', '#1d3345');
    const beamRail = group(motion, x, 0, LINE_Z);
    box(beamRail, 2.707, .159, .158, 0, 2.213, 0, P.iron);
    box(beamRail, 2.272, .035, .161, 0, 2.211, .003, metal(P.steel));
    for (const s of [-1, 1]) box(beamRail, .195, .092, .276, s * 1.286, 2.251, 0, P.gold);
    bake(beamRail);
    const gantry = group(motion);
    box(gantry, .347, .252, .241, 0, 2.199, 0, P.edge, .035);
    cylinder(gantry, .066, .676, 0, 1.806, 0, metal(P.alu));
    cylinder(gantry, .092, .071, 0, 1.642, 0, P.ink);
    box(gantry, .19, .028, .023, 0, 2.179, .122, GLOW.green);
    bake(gantry);
    const head = group(motion);
    const laser = group(head), spindle = group(head);
    box(laser, .205, .298, .218, 0, .416, 0, P.ink, .032);
    box(laser, .202, .048, .225, 0, .338, 0, P.orange);
    cylinder(laser, .079, .084, 0, .225, 0, metal(P.alu));
    cylinder(laser, .029, .106, 0, .139, 0, P.gold, 'y', 18, 2.49);
    rect(laser, .127, .054, 0, .461, .116, stripes);
    bake(laser);
    cylinder(spindle, .122, .276, 0, .387, 0, P.orange, 'y', 20);
    cylinder(spindle, .092, .141, 0, .196, 0, metal(P.steel));
    cylinder(spindle, .042, .091, 0, .097, 0, P.dark);
    cylinder(spindle, .012, .079, 0, .025, 0, metal(P.steel));
    cylinder(spindle, .092, .065, 0, .108, 0, darkGlass);
    wire(spindle, [V(.068,.126,0), V(.153,.198,0), V(.154,.5,0), V(.127,.565,0)], .03, P.iron);
    bake(spindle);
    const ray = cylinder(head, .0068, .096, 0, .043, 0, GLOW.orange, 'y', 10, .62);
    const glow = hotSpot(head);
    glow.position.y = .007;
    const stockRoot = group(motion, x, FIXTURE + .027, LINE_Z);
    const outline = [[-0.15891,0.02108],[-0.16553,0.01059],[-0.16518,-0.01195],[-0.15891,-0.02108],[-0.1461,-0.02442],[-0.12786,-0.02037],[-0.09982,-0.02334],[-0.08222,-0.01861],[0.05009,-0.01667],[0.0647,-0.02175],[0.0811,-0.03408],[0.11157,-0.03751],[0.13293,-0.0309],[0.14301,-0.02263],[0.15505,-0.02109],[0.16386,-0.01324],[0.16553,-0.00942],[0.16519,0.01078],[0.15704,0.01971],[0.15274,0.02185],[0.14301,0.02263],[0.13293,0.0309],[0.11157,0.03751],[0.0811,0.03408],[0.0647,0.02175],[0.05009,0.01667],[-0.08222,0.01861],[-0.09982,0.02334],[-0.12786,0.02037],[-0.1447,0.0244],[-0.15891,0.02108]];
    const sheet = new THREE.Shape();
    sheet.moveTo(-.424, -.314);
    sheet.lineTo(.424, -.314);
    sheet.lineTo(.424, .314);
    sheet.lineTo(-.424, .314);
    sheet.closePath();
    const carriersOut = carriers[0];
    const blanks = [], paths = [];
    const armData = rotorKeys.map(corner => floorParts.find(p => p.key === 'Arm' + corner));
    for (const [i, arm] of armData.entries()) {
        const sx = arm.corner.endsWith('R') ? 1 : -1;
        const sz = arm.corner.startsWith('F') ? 1 : -1;
        const actualYaw = Math.atan2(-arm.matrix.elements[2], arm.matrix.elements[0]);
        const rest = V(-25.5, 0, 0).applyMatrix4(arm.matrix);
        const geo = joinedGeometry([arm], true).translate(-rest.x, -rest.y, -rest.z).rotateY(-actualYaw);
        const cutout = piece(carriersOut.holder, geo, cadMat, 0, 0, 0);
        const initial = V(sx * .204, .0083, sz * .135);
        const startYaw = sx === 1 ? 0 : actualYaw < 0 ? -PI : PI;
        blanks.push({cutout, initial, rest, startYaw, actualYaw});
        const points = outline.map(([a,b]) => V(initial.x + sx * a, .0018, initial.z + sx * b));
        const hole = new THREE.Path(points.slice(0,-1).map(p => new THREE.Vector2(p.x, -p.z)));
        hole.closePath();
        sheet.holes.push(hole);
        const path = new THREE.CurvePath();
        for (let k = 1; k < points.length; k++) path.add(new THREE.LineCurve3(points[k-1], points[k]));
        const rim = piece(stockRoot, new THREE.TubeGeometry(path, 134, .0041, 6, true), GLOW.orange, 0, 0, 0);
        paths.push({path, rim});
    }
    const sheetMap = canvasTexture(128, 128, c => {
        c.fillStyle = '#212b33';
        c.fillRect(0,0,128,128);
        for (let col = 0; col < 16; col++) {
            for (let row = 0; row < 16; row++) {
                const flip = (row + col) % 4 < 2;
                c.fillStyle = flip ? '#4c5962' : '#273541';
                c.fillRect(8 * col, 8 * row, flip ? 7 : 8, flip ? 8 : 7);
            }
        }
    });
    sheetMap.wrapS = sheetMap.wrapT = THREE.RepeatWrapping;
    sheetMap.repeat.set(5.2, 5.2);
    const stockMaterial = new THREE.MeshPhongMaterial({map:sheetMap, side:THREE.DoubleSide, specular:0x374651, shininess:27});
    const plate = piece(stockRoot, new THREE.ExtrudeGeometry(sheet, {depth:.018, bevelEnabled:false}), stockMaterial, 0, -.018, 0);
    plate.rotation.x = -HALF;
    const jig = piece(carriersOut.holder, joinedGeometry(floorParts.filter(p => p.type === 'frame' && !p.key.startsWith('Arm')), true), cadMat, 0, 0, 0);
    const gridLifter = group(stockRoot);
    for (const s of [-1, 1]) {
        box(gridLifter, .055, .077, .624, s * .405, .043, -.325, P.iron);
        box(gridLifter, .077, .047, .103, s * .403, .031, .009, P.gold);
    }
    bake(gridLifter);
    animations.push((u,t) => {
        const isLaser = state.cut === 'laser';
        laser.visible = labelA.visible = isLaser;
        spindle.visible = labelB.visible = !isLaser;
        const progress = clamp((u - .066) / .466) * 4;
        const active = Math.min(3, Math.floor(progress));
        const p = progress - active;
        const path = paths[active].path;
        const ratio = clamp(p / .894);
        const cursor = path.getPoint(ratio);
        if (active < 3) cursor.lerp(paths[active + 1].path.getPoint(0), ease(.894, 1, p));
        const contact = windowed(u, .009, .066, .532, .577);
        const cutting = contact > .985 && p < .894;
        const park = 1 - contact;
        const px = x + mix(cursor.x, .612, park);
        const pz = LINE_Z + mix(cursor.z, -.324, park);
        gantry.position.set(px, 0, pz);
        beamRail.position.z = pz;
        head.position.set(px, FIXTURE + .029 + .431 * park + (!isLaser && p > .894 ? .049 * Math.sin(PI * (p - .894) / .106) : 0), pz);
        ray.visible = glow.visible = isLaser && cutting;
        glow.scale.setScalar(.139 + .018 * Math.cos(t * 260));
        paths.forEach(({rim}, i) => {
            const fraction = clamp((progress - i) / .894);
            rim.geometry.setDrawRange(0, Math.floor(134 * fraction) * 36);
            rim.material = isLaser && active === i && cutting ? GLOW.orange : GLOW.mint;
        });
        const discard = ease(.577, .676, u);
        stockRoot.position.set(x, FIXTURE + .027 + .122 * ease(.548, .598, u), LINE_Z - 1.835 * discard);
        stockRoot.visible = u < .68;
        const arrange = ease(.614, .725, u);
        for (const item of blanks) {
            item.cutout.visible = u < .744;
            item.cutout.position.lerpVectors(item.initial, item.rest, arrange);
            item.cutout.position.y += .052 * Math.sin(PI * arrange);
            item.cutout.rotation.y = mix(item.startYaw, item.actualYaw, arrange);
        }
        jig.visible = u >= .618 && u < .744;
        jig.scale.y = Math.max(.01, ease(.618, .696, u));
        carriersOut.modules.frame.visible = u >= .744;
    });
}
function hotSpot(parent) {
    const map = canvasTexture(96, 96, (c, w, h) => {
        const glow = c.createRadialGradient(48, 48, .5, 48, 48, 46);
        glow.addColorStop(0, '#ffffee');
        glow.addColorStop(.16, '#ffd864');
        glow.addColorStop(.4, '#ff82369e');
        glow.addColorStop(1, '#ff730000');
        c.fillStyle = glow;
        c.fillRect(0, 0, w, h);
    });
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending
    }));
    parent.add(sprite);
    return sprite;
}

// A handled part is first lifted clear of both seats. Its grip point and the
// robot's fingers share the same transform throughout the horizontal move.
function liftSlide(a, b, u, from, until, height, ramp = .24) {
    const f = clamp((u - from) / (until - from));
    const point = a.clone().lerp(b, ease(ramp, 1 - ramp, f));
    point.y = mix(a.y, height, ease(0, ramp, f));
    point.y = mix(point.y, b.y, ease(1 - ramp, 1, f));
    return point;
}
function moveBetween(a, b, u, from, until, height = 0) {
    const f = ease(from, until, u);
    const point = a.clone().lerp(b, f);
    point.y += Math.sin(PI * f) * height;
    return point;
}

function buildElectronics() {
    const x = X[1];
    const bench = group(hallPermanent, x, 0, 0);
    const supply = V(-.421, 1.044, .267);
    const nest = V(.231, 1.018, .083);
    const install = V(0, FIXTURE, LINE_Z);
    const homeX = .832, homeZ = -.044;
    const topPCB = .067;
    const contactY = nest.y + topPCB;
    const pitch = .182;
    const padPoints = [[-.051, -.041], [-.054, 0], [-.051, .041], [.05, .041], [.053, 0], [.05, -.041]];
    deckCabinet(bench, .847, .95, -.782, 1.669, 1.356, 3, P.alu);
    box(bench, .668, .15, .48, .158, .952, .037, P.ink, .021);
    box(bench, .587, .018, .418, .158, 1.036, .037, metal(P.steel));
    box(bench, .27, .012, .237, nest.x, 1.051, nest.z, 0x215762);
    for (const side of [-1, 1]) {
        for (const end of [-1, 1]) {
            const dx = nest.x + side * .096;
            const dz = nest.z + end * .052;
            box(bench, .03, .024, .044, dx, 1.066, dz, P.gold, .005);
            cylinder(bench, .007, .006, dx, 1.08, dz, P.iron, 'y', 8);
        }
    }
    for (let j = 0; j < 3; j++) {
        const rx = .296 + j * .333;
        box(bench, .133, .425, .076, rx, 1.147, -.984, P.iron);
        cylinder(bench, .25, .162, rx, 1.407, -.924, j === 1 ? P.orange : P.turquoise, 'x', 24);
        for (const side of [-1, 1]) {
            cylinder(bench, .272, .025, rx + side * .093, 1.407, -.924, P.dark, 'x', 24);
            cylinder(bench, .105, .034, rx + side * .106, 1.407, -.924, metal(P.steel), 'x', 16);
        }
        box(bench, .095, .018, .668, rx, 1.109, -.583, P.steel).rotation.x = .306;
    }
    // Both axes of the iron are supported on the right. Nothing travels
    // between the iron and the frame; H-01 alone handles the actual CAD board.
    box(bench, .164, 1.318, .193, 1.163, 1.566, -.387, P.iron);
    box(bench, .171, .597, .210, 1.163, 1.46, -.387, P.ocean);
    box(bench, 1.439, .181, .135, .542, 2.213, -.323, P.iron, .019);
    box(bench, 1.34, .048, .042, .534, 2.209, -.24, metal(P.alu));
    box(bench, 1.792, .237, .215, .765, 2.437, -.367, P.ocean, .031);
    sign(bench, '02  /  ELECTRONICS', 1.611, .153, .758, 2.438, -.249);
    monitor(bench, 1.345, 1.547, .023, -.42, 1.018);
    stacklight(bench, 1.441, 2.551, -.358);
    rect(bench, .374, .066, .838, 1.024, -.056, stripes);
    // Board magazine, index belt and H-01 cycle button.
    box(bench, 1.065, .139, .315, -.822, .991, supply.z, P.iron, .019);
    box(bench, .976, .023, .201, -.81, 1.0715, supply.z, P.dark);
    cylinder(bench, .067, .916, -1.247, .462, .143, P.edge);
    box(bench, .286, .102, .295, -1.247, .055, .143, P.ink, .019);
    for (const side of [-1, 1]) {
        box(bench, .767, .026, .036, -.693, 1.081, supply.z + side * .125, metal(P.steel));
    }
    box(bench, .227, .092, .245, -1.166, 1.095, .258, P.ocean, .021);
    cylinder(bench, .076, .024, -1.166, 1.147, .263, P.ink);
    sign(bench, 'PCB   IN', .518, .08, -.704, .994, .434, '#dbfffe');
    bake(bench);
    const startButton = cylinder(motion, .055, .033, x - 1.166, 1.169, .263, GLOW.green);
    const feed = group(motion, x, supply.y + .053, supply.z);
    for (let i = 1; i < 4; i++) cadReplica(feed, 'AIOInstalled', supply.x - pitch * i - .003, 0, 0);
    bake(feed);
    const robot = humanoid(x - .565, -.117, 1, P.turquoise, {1:V(1.02, .22, .54)});
    const slider = group(motion);
    box(slider, .204, .129, .674, 0, 2.19, -.113, P.alu, .014);
    box(slider, .182, .187, .159, 0, 2.214, -.309, P.ocean, .02);
    box(slider, .147, .045, .66, 0, 2.128, -.109, P.dark);
    bake(slider);
    const collar = group(motion);
    box(collar, .223, .243, .195, 0, 2.112, 0, P.iron, .029);
    cylinder(collar, .055, .56, 0, 1.766, 0, metal(P.alu));
    box(collar, .114, .022, .016, 0, 2.096, .098, GLOW.mint);
    bake(collar);
    const iron = group(motion);
    cylinder(iron, .089, .21, 0, .421, 0, P.orange, 'y', 16, .95);
    cylinder(iron, .072, .065, 0, .31, 0, metal(P.steel));
    cylinder(iron, .043, .18, 0, .192, 0, P.ink);
    cylinder(iron, .0065, .106, 0, .053, 0, metal(P.alu), 'y', 12, 4.31);
    bar(iron, V(.096, .296, 0), V(.026, .061, 0), .012, .012, P.iron, true);
    bar(iron, V(.026, .061, 0), V(.006, .005, 0), .003, .003, metal(P.steel), true);
    wire(iron, [V(.096,.286,0), V(.117,.421,0), V(.093,.516,0), V(.042,.53,0)], .009, P.dark);
    bake(iron);
    const glow = hotSpot(iron);
    glow.position.set(0, .007, .003);
    const board = carriers[1].modules.control;
    const pads = padPoints.map(([dx, dz]) => cylinder(board, .0088, .004, dx, .065, dz, P.gold, 'y', 10));
    const grasp = v => v.clone().add(V(x - .002, .065, -.017));
    const wait = V(x - .534, 1.214, .515);
    animations.push((u,t) => {
        const toJig = liftSlide(supply, nest, u, .013, .151, 1.244);
        const toBody = liftSlide(nest, install, u, .613, .746, 1.261);
        const boardAt = u < .292 ? toJig : toBody;
        board.position.copy(boardAt).sub(install);
        feed.position.x = x + pitch * ease(.821, .979, u);
        const button = windowed(u, .158, .219, .255, .337);
        startButton.position.y = 1.169 - .012 * button;
        const left = V(x - 1.166, 1.312 - .139 * button, .244 - .073 * (1 - button));
        let right;
        if (u < .152) right = grasp(toJig);
        else if (u < .559) right = moveBetween(grasp(nest), wait, u, .155, .22, .087);
        else if (u < .613) right = moveBetween(wait, grasp(nest), u, .56, .613, .082);
        else if (u < .747) right = grasp(toBody);
        else right = liftSlide(grasp(install), grasp(supply), u, .748, .99, 1.345, .222);
        const look = .17 + .63 * windowed(u, .04, .13, .659, .82);
        robot(t, left, right, look, .521);
        // First traverse with the spindle raised, then descend on the fixture.
        // After the last pad, retract vertically *before* returning to park.
        const active = windowed(u, .229, .254, .51, .559);
        const down = windowed(u, .254, .27, .475, .51);
        const phase = clamp((u - .27) / .205) * padPoints.length;
        const i = Math.min(padPoints.length - 1, Math.floor(phase));
        const f = phase - i;
        const step = ease(.69, 1, f);
        const [x0,z0] = padPoints[i];
        const [x1,z1] = padPoints[Math.min(i + 1, padPoints.length - 1)];
        const px = x + mix(homeX, nest.x + mix(x0, x1, step), active);
        const pz = mix(homeZ, nest.z + mix(z0, z1, step), active);
        const atPad = windowed(f, 0, .14, .51, .679);
        const py = contactY + .381 * (1 - down) + .042 * (1 - atPad);
        slider.position.x = px;
        collar.position.set(px, 0, pz);
        iron.position.set(px, py, pz);
        glow.visible = down > .997 && atPad > .96;
        glow.scale.setScalar(.122 + .017 * Math.sin(196 * t));
        pads.forEach((pad, j) => { pad.material = phase > j + .318 ? metal(P.alu) : finish(P.gold); });
    });
}


function buildAssembly() {
    const x = X[2];
    const bay = group(hallPermanent, x, 0, 0);
    const deckX = .852, deckZ = .65, deckY = 1.467;
    const propX = .848, propZ = .672, propY = 1.204;
    const leftSeat = V(-deckX, deckY, deckZ);
    const rightSeat = V(deckX, deckY - .011, deckZ);
    const target = V(0, FIXTURE, LINE_Z);
    const products = carriers[2].modules;
    const shuttles = [], lifters = [], spare = [], extensions = [];
    deckCabinet(bay, 0, .99, -1.46, 3.171, .799, 4, P.alu);
    for (const side of [-1, 1]) {
        const s = side * 1.373;
        const left = side < 0;
        const accent = left ? P.turquoise : P.orange;
        const width = left ? .464 : .684;
        box(bay, .09, 2.46, .09, s, 1.277, -.78, P.iron);
        box(bay, .108, .667, .108, s, .39, -.78, P.gold);
        for (let j = 0; j < 3; j++) {
            const tray = crate(bay, .481, .18, .378, side * (.328 + .515 * j), 1.016, -1.402, j % 2 ? P.ocean : P.blue);
            tray.rotation.x = .119;
        }
        // The lower nests are cantilevered above the conveyor. The product can
        // pass underneath; upper kit drawers park outside the work envelope.
        box(bay, .173, 1.164, .182, side * 1.137, .584, .089, P.edge, .014);
        box(bay, .197, .261, .193, side * 1.137, .663, .089, accent, .014);
        box(bay, .684, .087, .364, side * 1.03, 1.127, .197, P.iron, .021);
        box(bay, .467, .033, .782, side * propX, propY - .023, propZ, P.edge, .013);
        box(bay, .44, .008, .745, side * propX, propY - .004, propZ, P.alu);
        for (const end of [-1, 1]) {
            cylinder(bay, .07, .008, side * propX, propY, propZ + end * .198, P.ink);
            box(bay, .011, .009, .59, side * propX + end * .205, propY, propZ, accent);
        }
        box(bay, .157, 1.458, .152, side * 1.678, .733, .091, P.iron, .011);
        box(bay, .2, .103, .294, side * 1.678, .061, .089, P.dark);
        box(bay, .343, .118, .818, side * 1.646, deckY - .134, .503, P.iron);
        box(bay, .15, .071, .167, side * 1.279, 1.174, .174, accent, .019);
        cylinder(bay, .051, .012, side * 1.279, 1.214, .174, GLOW.green);
        const slide = group(motion);
        box(slide, width, .042, .74, 0, -.025, 0, P.iron, .012);
        box(slide, width - .016, .008, .731, 0, -.004, 0, metal(P.steel));
        box(slide, width * .723, .017, .011, 0, -.022, .37, accent);
        const slides = [];
        for (const dz of [-.248, .248]) {
            slides.push(box(motion, 1, .033, .046, 0, deckY - .063, deckZ + dz, metal(P.alu)));
            box(bay, .478, .062, .079, side * 1.602, deckY - .079, deckZ + dz, P.edge);
        }
        extensions.push(slides);
        bake(slide);
        shuttles.push(slide);
        const kit = piece(slide, cadModules[left ? 'cap' : 'drive'], cadMat, 0, left ? 0 : -.011, 0);
        spare.push(kit);
        const tool = group(motion);
        box(tool, .06, .029, .451, 0, .182, 0, P.iron, .006);
        box(tool, .098, .038, .156, 0, .204, 0, accent, .008);
        for (const corner of left ? ['FL','RL'] : ['FR','RR']) {
            const dz = motorAxis[corner].z;
            cylinder(tool, .023, .066, 0, .142, dz, P.iron, 'y', 12);
            cylinder(tool, .037, .013, 0, .105, dz, GLOW.mint, 'y', 12);
        }
        lifters.push(bake(tool));
    }
    box(bay, 3.13, .24, .314, 0, 2.581, -.782, P.iron, .034);
    box(bay, 2.927, .048, .279, 0, 2.449, -.707, GLOW.white);
    sign(bay, '03   /   FINAL ASSEMBLY', 2.287, .185, 0, 2.583, -.617, '#cef9ed');
    monitor(bay, .004, 1.593, -1.213, 0, 1.228);
    bake(bay);
    // Independent elbow guides keep the wrists in separate workspaces.
    const feederElbow = side => tip => {
        const f = ease(0.395, 0.91, side * (tip.x - x));
        return V(side * mix(0.11, -1, f), mix(0.91, 0.136, f), mix(-0.3, 0.12, f));
    };
    const left = humanoid(x - .772, -.049, 2, P.turquoise, {1:feederElbow(-1)});
    const right = humanoid(x + .772, -.049, 3, P.orange, {'-1':feederElbow(1)});
    const motorTool = group(motion);
    for (const corner of rotorKeys) {
        const center = motorAxis[corner];
        bar(motorTool, V(.057, .151, 0), V(center.x, .122, center.z), .024, .026, P.steel);
        cylinder(motorTool, .025, .049, center.x, .106, center.z, P.iron, 'y', 12);
        cylinder(motorTool, .033, .012, center.x, .081, center.z, P.orange, 'y', 12);
    }
    box(motorTool, .159, .044, .077, .084, .156, -.005, P.ocean, .012);
    bake(motorTool);
    const capGrip = v => v.clone().add(V(x - .042, .13, .029));
    const driveGrip = v => v.clone().add(V(x + .086, .18, -.019));
    const bladeGrip = v => v.clone().add(V(x, .224, -.016));
    animations.push((u,t) => {
        // Only one kit crosses the centre line at a time. With the motor
        // yoke fully back at its dock, H-02 has exclusive access to the deck.
        const drive = liftSlide(rightSeat, target, u, .009, .162, 1.541);
        const tool = u < .164 ? drive : liftSlide(target, rightSeat, u, .164, .288, 1.561);
        const cap = liftSlide(leftSeat, target, u, .295, .467, 1.548);
        products.drive.position.copy(drive).sub(target);
        products.cap.position.copy(cap).sub(target);
        motorTool.position.set(x + tool.x, tool.y, tool.z);
        const inner = [], outer = [];
        for (const [index, side] of [-1, 1].entries()) {
            const isLeft = index === 0;
            const out = windowed(u, isLeft ? .419 : .327, isLeft ? .51 : .415, .872, .954);
            const trayX = side * mix(deckX, 1.546, out);
            shuttles[index].position.set(x + trayX, deckY, deckZ);
            for (const rod of extensions[index]) {
                rod.position.x = x + (trayX + side * 1.691) / 2;
                rod.scale.x = 1.691 - Math.abs(trayX);
            }
            spare[index].visible = u >= .837;
            if (!isLeft && u > .29) motorTool.position.x = x + trayX;
            const corners = isLeft ? ['FL', 'RL'] : ['FR', 'RR'];
            const axisX = motorAxis[corners[0]].x;
            const propStand = V(side * propX, propY - .07, propZ);
            const propSeat = V(axisX, FIXTURE, LINE_Z);
            const props = liftSlide(propStand, propSeat, u, .592, .724, 1.323);
            for (const code of corners) {
                products[code].position.copy(motorAxis[code]).add(props).sub(propSeat);
            }
            const bridge = u < .727 ? props : liftSlide(propSeat, propStand, u, .727, .815, 1.306);
            lifters[index].position.set(x + bridge.x, bridge.y, bridge.z);
            const hover = V(x + side * .459, 1.574, .738);
            let grip;
            if (u < .468) {
                grip = isLeft ? capGrip(cap) : driveGrip(tool);
                if (!isLeft && u > .29) {
                    const up = driveGrip(rightSeat).add(V(0, .134, 0));
                    grip = u < .323 ? moveBetween(driveGrip(rightSeat), up, u, .29, .323) :
                        moveBetween(up, hover, u, .323, .416, .033);
                }
            } else if (u < .592) {
                const hand = isLeft ? capGrip(target) : hover;
                grip = liftSlide(hand, bladeGrip(propStand), u, .469, .59, isLeft ? 1.456 : 1.574, .258);
            } else if (u < .816) {
                grip = bladeGrip(bridge);
            } else if (u < .872) {
                grip = moveBetween(bladeGrip(propStand), hover, u, .816, .872, .064);
            } else {
                const next = isLeft ? capGrip(leftSeat) : driveGrip(rightSeat);
                grip = moveBetween(hover, next, u, .95, 1, .087);
            }
            inner.push(grip);
            const press = windowed(u, .255 + .133 * index, .342 + .133 * index, .4 + .133 * index, .532 + .133 * index);
            outer.push(V(x + side * 1.279, 1.356 - .135 * press, .157 - .058 * (1 - press)));
        }
        left(t, outer[0], inner[0], .544, .48);
        right(t, inner[1], outer[1], -.538, .467);
    });
}

function inspectionRobot(x) {
    const axis = V(x + 1.153, 1.156, -.143);
    const pedestal = group(hallPermanent, axis.x, 0, axis.z);
    contact(pedestal, 1.55, 1.243, 0, 0);
    box(pedestal, .705, .122, .683, 0, .066, 0, P.ink, .036);
    cylinder(pedestal, .31, .521, 0, .366, 0, P.edge, 'y', 18, .805);
    cylinder(pedestal, .26, .091, 0, .662, 0, P.orange, 'y', 24);
    cylinder(pedestal, .236, .078, 0, .73, 0, P.ink, 'y', 24);
    sign(pedestal, 'QC–04', .29, .097, 0, .446, .29, '#ffecca', '#172b41');
    for (const dx of [-.267,.267]) {
        for (const dz of [-.263,.263]) cylinder(pedestal, .041, .053, dx, .145, dz, metal(P.alu), 'y', 6);
    }
    bake(pedestal);
    const turret = group(motion, axis.x, 0, axis.z);
    cylinder(turret, .255, .115, 0, .813, 0, P.orange, 'y', 22);
    for (const s of [-1, 1]) box(turret, .282, .358, .097, 0, .994, s * .122, P.orange, .031);
    bodyJoint(turret, 0, axis.y, 0, .182, 'z', P.gold);
    bake(turret);
    const lengthA = 1.035, lengthB = 1.039;
    const links = [lengthA, lengthB].map((length, i) => {
        const link = group(motion);
        const w = i ? .176 : .215;
        box(link, w, length, w, 0, length / 2, 0, P.orange, .034);
        for (const s of [-1,1]) {
            box(link, w * .534, length * .601, .027, 0, length * .512, s * w * .506, P.gold, .007);
            cylinder(link, .026, length * .74, -w * .47, length * .54, s * w * .29, metal(P.steel));
        }
        box(link, w + .028, .081, w + .022, 0, .245, 0, P.ink, .011);
        wire(link, [V(.015,.046,.048),V(.135,.191,.071),V(.171,.519,.079),V(.151,.816,.063),V(.031,1,.053)], .016, P.ink);
        return bake(link);
    });
    const elbow = group(motion), wrist = group(motion);
    bodyJoint(elbow, 0, 0, 0, .158, 'z', P.orange);
    bodyJoint(wrist, 0, 0, 0, .115, 'z', P.gold);
    bake(elbow);
    bake(wrist);
    const tool = group(motion);
    cylinder(tool, .058, .21, 0, .409, 0, metal(P.alu));
    cylinder(tool, .081, .046, 0, .356, 0, P.dark);
    box(tool, 1.162, .06, .089, 0, .306, 0, P.edge, .011);
    box(tool, .256, .067, .138, 0, .303, 0, P.orange, .019);
    box(tool, .15, .028, .01, 0, .302, .071, GLOW.mint);
    bake(tool);
    const jaws = [-1,1].map(side => {
        const jaw = group(tool);
        box(jaw, .046, .054, .479, 0, .269, 0, P.iron, .009);
        for (const s of [-1,1]) {
            box(jaw, .035, .321, .066, 0, .115, s * .192, metal(P.steel));
            box(jaw, .056, .076, .088, 0, -.024, s * .192, P.orange, .009);
            box(jaw, .011, .049, .077, -side * .028, -.039, s * .192, P.dark);
        }
        return bake(jaw);
    });
    return (base, pinch) => {
        const goal = base.clone().add(V(0, .507, 0));
        const bend = solveArm(axis, goal, lengthA, lengthB, AXIS_Y);
        const yaw = Math.atan2(axis.z - goal.z, goal.x - axis.x);
        turret.rotation.y = elbow.rotation.y = wrist.rotation.y = yaw;
        elbow.position.copy(bend);
        wrist.position.copy(goal);
        tool.position.copy(base);
        jaws[0].position.x = -mix(.575, .536, pinch);
        jaws[1].position.x = -jaws[0].position.x;
        for (const [link,a,b] of [[links[0],axis,bend],[links[1],bend,goal]]) {
            const d = b.clone().sub(a);
            const along = d.x * Math.cos(yaw) - d.z * Math.sin(yaw);
            link.position.copy(a);
            link.rotation.set(0, yaw, -Math.atan2(along, d.y), 'YXZ');
        }
    };
}
function buildInspection() {
    const x = X[3];
    const cell = group(hallPermanent, x, 0, 0);
    // Red transverse roller lane to the rework bay, independent of the
    // green through route. A second carrier keeps consecutive failures apart.
    const reworkEnd = -3.454;
    box(cell, 1.083, .18, 4.151, 0, .756, -1.864, P.iron);
    for (let j = 0; j < 29; j++) {
        const rz = .141 - .14 * j;
        cylinder(cell, .063, 1.05, 0, BELT - .063, rz, j % 3 === 0 ? P.edge : metal(P.steel), 'x', 12);
    }
    for (const s of [-1, 1]) {
        const rx = s * .584;
        box(cell, .12, .16, 4.16, rx, .796, -1.858, P.red, .012);
        box(cell, .051, .023, 3.552, rx, .886, -1.795, GLOW.red);
        for (const z of [-.34, -1.57, -2.711, -3.681]) {
            box(cell, .089, .717, .122, rx - s * .031, .376, z, P.edge);
            box(cell, .188, .08, .192, rx - s * .031, .045, z, P.dark);
        }
        for (let j = 0; j < 4; j++) {
            box(cell, .212, .011, .046, s * .08, BELT + .002, -.158 - j * .552, P.red).rotation.y = -s * .647;
        }
        box(cell, .172, .969, 1.589, s * .674, 1.258, -3.138, P.pale, .031);
        box(cell, .096, .618, .067, s * .657, 1.217, -2.333, P.red);
        box(cell, .032, .482, .037, s * .573, 1.219, -2.353, GLOW.red);
    }
    box(cell, 1.546, .253, 1.671, 0, 1.716, -3.132, P.ink, .025);
    box(cell, 1.281, .725, .046, 0, 1.223, -3.924, P.dark);
    box(cell, 1.221, .053, .652, 0, 1.569, -2.792, GLOW.white);
    sign(cell, 'REWORK', 1.171, .189, 0, 1.709, -2.286, '#fff8e9', '#bd393f');
    rect(cell, 1.204, .058, 0, 1.553, -2.32, stripes);
    sign(cell, 'REWORK', .839, .184, 0, .914, -1.897, '#fff9de', '#9f2829', 0, true);
    // The optical bar parks to the left before the transfer robot can enter.
    box(cell, .718, .12, .48, -1.185, .064, -.117, P.ink, .021);
    box(cell, .161, 1.907, .179, -1.198, .982, -.047, P.edge);
    box(cell, .172, .638, .191, -1.198, .627, -.047, P.pale);
    box(cell, .154, .107, .709, -1.198, 1.744, .196, P.iron);
    box(cell, .176, .101, 1.107, -1.224, 1.68, .779, P.ocean);
    box(cell, .713, .454, .138, -1.177, 2.067, -.064, P.ink, .027);
    sign(cell, '04   /   TEST', .598, .107, -1.177, 2.181, .014, '#ccedf9');
    box(cell, .629, .117, .036, .833, .775, LINE_Z + .616, P.ink);
    sign(cell, 'PASS  >', .575, .093, .833, .782, LINE_Z + .643, '#b9ff93');
    bake(cell);
    const stateSigns = ['TESTING','PASS','FAIL'].map((word,i) =>
        sign(motion, word, .601, .196, x - 1.177, 1.997, .014, '#102536', ['#60d7ff','#baff77','#ff716b'][i]));
    const beacon = cylinder(motion, .074, .134, x - 1.177, 2.357, -.043, GLOW.blue);
    const passLine = box(motion, .721, .021, .073, x + .812, .91, LINE_Z + .552, GLOW.green);
    const failLine = box(motion, .726, .037, .096, x, 1.86, -2.487, GLOW.red);
    const scan = group(motion, x, 0, LINE_Z);
    box(scan, .081, .056, .983, 0, 1.584, 0, P.iron, .008);
    box(scan, .044, .017, .958, 0, 1.547, 0, GLOW.mint);
    box(scan, .193, .132, .158, 0, 1.667, -.41, P.ocean, .018);
    cylinder(scan, .053, .082, 0, 1.562, -.407, metal(P.alu));
    cylinder(scan, .041, .016, 0, 1.516, -.407, GLOW.blue);
    bake(scan);
    const boom = box(motion, 1, .062, .067, x, 1.703, LINE_Z - .412, metal(P.alu));
    const beam = group(motion, x, 0, LINE_Z);
    box(beam, .008, .535, .827, 0, 1.272, 0, new THREE.MeshBasicMaterial({
        color:0x32fff2, transparent:true, opacity:.224, blending:THREE.AdditiveBlending, depthWrite:false
    }));
    box(beam, .02, .012, .826, 0, 1.006, 0, GLOW.mint);
    const robot = inspectionRobot(x);
    const carrier = carriers[3];
    const overflow = carrier.holder.clone(true);
    motion.add(overflow);
    const receive = V(x, FIXTURE, LINE_Z);
    const discharge = V(x, FIXTURE, REROUTE_Z);
    const standby = V(x + .106, 1.482, -.454);
    const autoHeight = 1.463;
    animations.push((u,t) => {
        const c = Math.floor(t);
        const reject = failed(c + 2);
        const known = c + 2 <= state.checked;
        const verdict = known ? (reject ? 2 : 1) : 0;
        const arriving = failed(c + 1);
        const scanX = -.931 + .454 * ease(.002, .035, u) + .953 * ease(.035, .176, u) - 1.407 * ease(.18, .33, u);
        scan.position.x = beam.position.x = x + scanX;
        boom.scale.x = scanX + 1.221;
        boom.position.x = x - 1.221 + boom.scale.x / 2;
        beam.visible = u > .034 && u < .178;
        stateSigns.forEach((label,i) => { label.visible = i === verdict; });
        beacon.material = [GLOW.blue, GLOW.green, GLOW.red][verdict];
        passLine.material = verdict === 1 ? GLOW.green : finish(0x345d56);
        failLine.material = reject || (arriving && u < .7) ? GLOW.red : finish(0x842b35);
        for (const [i,key] of rotorKeys.entries()) {
            const direction = i === 0 || i === 3 ? 1 : -1;
            carrier.modules[key].rotation.y = direction * TURN * 4 * ease(.185, .354, u);
        }
        let pose = standby;
        let pinch = 0;
        if (reject) {
            const reroute = liftSlide(receive, discharge, u, .543, .8, 1.382, .227);
            carrier.holder.position.copy(reroute);
            if (u < .543) {
                pose = liftSlide(standby, receive, u, .367, .504, autoHeight, .302);
            } else if (u < .837) {
                pose = reroute;
            } else {
                pose = liftSlide(discharge, standby, u, .837, .991, autoHeight, .35);
            }
            pinch = windowed(u, .505, .54, .803, .835);
        } else {
            carrier.holder.position.y = FIXTURE;
            carrier.holder.position.z = LINE_Z;
        }
        robot(pose, pinch);
        overflow.visible = arriving && u < .718;
        overflow.position.set(x, FIXTURE, mix(REROUTE_Z, reworkEnd, ease(.03, .697, u)));
    });
}

// Station 05: separate crease axes for tray walls, dust flaps and major flaps.
function foldingCarton(x) {
    const blank = group(motion, x, CARTON_Y, LINE_Z);
    const sides = [], ends = [], lids = [], dust = [];
    const sheet = .014, hinge = BOX_W / 2 - sheet / 2;
    const lip = BOX_H - sheet / 2;
    const sideH = lip - sheet / 2, endH = sideH - .017;
    box(blank, BOX_W - sheet, sheet, BOX_D - sheet, 0, sheet / 2, 0, P.woodHi);
    for (const s of [-1, 1]) {
        const side = group(blank, s * hinge, sheet / 2, 0);
        box(side, sheet, sideH, BOX_D, 0, sideH / 2, 0, P.carton);
        box(side, .004, .026, BOX_D - .02, s * sheet / 2, .067, 0, P.orangeDark);
        box(side, .016, .008, BOX_D, 0, .01, 0, P.wood);
        sign(side, 'DRONE WORKS', .458, .082, s * .009, .225, 0, '#684329', null, s * HALF);
        const lid = group(side, 0, sideH, 0);
        box(lid, sheet, hinge - .004, BOX_D - .004, 0, hinge / 2, 0, P.carton);
        box(lid, .0144, .008, BOX_D - .008, 0, .011, 0, P.wood);
        box(lid, .0145, .006, BOX_D - .007, 0, hinge - .006, 0, P.woodHi);
        sides.push(side);
        lids.push(lid);
        const end = group(blank, 0, sheet / 2, s * (BOX_D / 2 - sheet / 2));
        box(end, BOX_W - .031, endH, sheet, 0, endH / 2, 0, P.carton);
        box(end, BOX_W - .034, .007, .016, 0, .012, 0, P.wood);
        if (s === 1) {
            rect(end, .246, .11, -.285, .215, .01, cartonPrint);
            sign(end, 'JM35', .273, .104, .271, .215, .009, '#59412c');
        }
        const flap = group(end, 0, endH, 0);
        box(flap, BOX_W - .043, .201, sheet, 0, .102, 0, P.woodHi);
        box(flap, BOX_W - .05, .009, .015, 0, .015, 0, P.wood);
        ends.push(end);
        dust.push(flap);
    }
    return {blank, hinge, lip, sides, lids, ends, dust};
}

// Compact cantilever drives. Each tool has its own rail, slide and Z piston.
function toolSlide(x, color, height, offset) {
    const rail = group(motion, 0, height, 0);
    box(rail, .151, .104, .238, 0, 0, -.126, color, .012);
    box(rail, .09, .079, .163, 0, -.029, -.005, P.ink);
    bake(rail);
    const guide = box(motion, .064, .048, 1, 0, height, 0, metal(P.steel));
    const carriage = group(motion);
    box(carriage, .17, .129, .151, 0, 0, 0, color, .02);
    cylinder(carriage, .052, .122, 0, -.092, 0, P.iron);
    box(carriage, .084, .022, .022, 0, 0, .077, GLOW.mint);
    bake(carriage);
    const piston = cylinder(motion, .031, 1, 0, 0, 0, metal(P.alu));
    return point => {
        const px = x + point.x;
        const pz = point.z + offset;
        rail.position.x = px;
        guide.position.x = px;
        guide.scale.z = pz + .104;
        guide.position.z = (pz - .104) / 2;
        carriage.position.set(px, height, pz);
        piston.position.set(px, (height + point.y) / 2, pz);
        piston.scale.y = Math.max(.012, height - point.y);
    };
}


function tapeApplicator(x) {
    const top = CARTON_Y + BOX_H;
    const edge = BOX_D / 2;
    const rear = LINE_Z - edge, front = LINE_Z + edge;
    const rollerR = .056;
    const rest = V(-1.128, 1.421, .061);
    const entry = V(0, top - TAPE_END, rear - rollerR);
    const exit = V(0, top - TAPE_END, front + rollerR);
    const slide = toolSlide(x, P.orange, 2.228, .075);
    const machine = group(motion);
    const support = group(machine);
    box(support, .189, .09, .137, 0, .415, .075, P.iron, .015);
    box(support, .134, .027, .01, 0, .423, .147, GLOW.mint);
    for (const s of [-1,1]) {
        bar(support, V(s*.092,.409,.068), V(s*.092,.029,.001), .022, .025, P.iron);
        bar(support, V(s*.088,.416,.07), V(s*.088,.314,-.113), .026, .024, P.orange);
        cylinder(support, .036, .021, s*.103, .314, -.113, P.ink, 'x', 14);
        cylinder(support, .023, .025, s*.092, .002, 0, P.gold, 'x', 12);
    }
    box(support, .151, .034, .04, 0, .143, .01, P.orange, .007);
    cylinder(support, .016, .146, 0, .121, .011, metal(P.steel), 'x', 16);
    bar(support, V(0,.314,.032), V(0,.057,.031), .105, .006, P.tape);
    bake(support);
    const roll = group(machine, 0, .314, -.113);
    cylinder(roll, .144, .111, 0, 0, 0, P.tape, 'x', 36);
    cylinder(roll, .084, .117, 0, 0, 0, P.cream, 'x', 32);
    cylinder(roll, .063, .12, 0, 0, 0, P.wood, 'x', 26);
    cylinder(roll, .032, .192, 0, 0, 0, metal(P.steel), 'x', 18);
    for (const s of [-1,1]) {
        box(roll, .004, .044, .019, s*.057, .111, 0, P.orangeDark);
        for (let i = 0; i < 6; i++) {
            const angle = TURN * i / 6;
            cylinder(roll, .009, .007, s*.061, .073 * Math.cos(angle), .073 * Math.sin(angle), P.iron, 'x', 10);
        }
    }
    bake(roll);
    const roller = group(machine);
    cylinder(roller, rollerR, .15, 0, 0, 0, P.dark, 'x', 24);
    for (const s of [-1,1]) cylinder(roller, .039, .014, s*.074, 0, 0, metal(P.alu), 'x', 16);
    bake(roller);
    const knife = box(machine, .122, .029, .005, 0, .098, .063, metal(P.alu));
    const seal = group(motion, x, top, LINE_Z);
    const first = box(seal, .101, 1, .005, 0, 0, -edge - .001, P.tape);
    const seam = box(seal, .102, .005, 1, 0, .001, 0, P.tape);
    const last = box(seal, .101, 1, .005, 0, 0, edge + .001, P.tape);
    return u => {
        const start = ease(.397, .415, u);
        const a = ease(.415, .427, u) * HALF;
        const sweep = ease(.427, .525, u);
        const b = ease(.525, .537, u) * HALF;
        const finish = ease(.537, .555, u);
        const unwind = (start + finish) * TAPE_END + sweep * BOX_D;
        seal.visible = u > .397 && u < SEALED;
        first.visible = start > .001;
        first.scale.y = TAPE_END * start;
        first.position.y = -TAPE_END + first.scale.y / 2;
        seam.visible = sweep > .001;
        seam.scale.z = BOX_D * sweep;
        seam.position.z = -edge + seam.scale.z / 2;
        last.visible = finish > .001;
        last.scale.y = TAPE_END * finish;
        last.position.y = -last.scale.y / 2;
        let pos;
        if (u < .397) {
            // Extend along the unoccupied left side and cross in front of the
            // closed carton, never through H-04's withdrawing hand.
            const forward = V(rest.x, 1.482, 1.074);
            const overhead = V(0, 1.482, forward.z);
            const atRear = V(0, 1.482, entry.z);
            if (u < .326) pos = moveBetween(rest, forward, u, .238, .321);
            else if (u < .357) pos = moveBetween(forward, overhead, u, .326, .357);
            else if (u < .381) pos = moveBetween(overhead, atRear, u, .357, .381);
            else pos = moveBetween(atRear, entry, u, .381, .397);
        } else if (u < .566) {
            const y = top - TAPE_END * (1 - start + finish) + rollerR * (Math.sin(a) + Math.cos(b) - 1);
            const z = rear + BOX_D * sweep + rollerR * (-Math.cos(a) + Math.sin(b));
            pos = V(0, y, z);
        } else {
            pos = liftSlide(exit, rest, u, .566, .675, 1.535, .235);
        }
        machine.position.set(x + pos.x, pos.y, pos.z);
        slide(pos.clone().add(V(0,.444,0)));
        roll.rotation.x = unwind / .144;
        roller.rotation.x = -unwind / rollerR;
        knife.position.z = .068 - .046 * windowed(u, .555, .565, .568, .59);
    };
}


function labelApplicator(x, bay) {
    const top = CARTON_Y + BOX_H;
    const feedX = 1.252, mouth = .137, feedY = 1.416;
    const pick = V(feedX, feedY + .002, mouth + .085);
    const place = V(.266, top + .005, LINE_Z - .17);
    const park = V(feedX, 1.656, pick.z);
    const printer = group(bay, feedX, feedY, mouth);
    box(printer, .19, 1.166, .164, 0, -.856, -.286, P.iron);
    box(printer, .545, .477, .511, 0, -.013, -.269, P.pale, .042);
    box(printer, .489, .377, .038, 0, -.01, -.029, P.ink, .01);
    sign(printer, 'LABEL', .286, .073, -.049, .11, -.002, '#a3fff1');
    box(printer, .323, .047, .024, 0, .002, -.009, P.dark);
    box(printer, .299, .016, .214, 0, -.012, .074, metal(P.alu));
    box(printer, .045, .045, .02, .174, .108, -.009, GLOW.green);
    cylinder(printer, .139, .228, 0, .242, -.295, P.cream, 'x', 28);
    cylinder(printer, .056, .241, 0, .242, -.295, P.wood, 'x', 20);
    cylinder(printer, .027, .383, 0, .242, -.295, P.iron, 'x', 16);
    for (const s of [-1, 1]) box(printer, .038, .125, .122, s * .16, .214, -.295, P.ocean, .009);
    const pad = group(motion);
    box(pad, .236, .033, .136, 0, .023, 0, P.ink, .008);
    box(pad, .217, .074, .129, 0, .073, 0, P.ocean, .016);
    box(pad, .125, .018, .011, 0, .072, .066, GLOW.mint);
    cylinder(pad, .056, .077, 0, .141, 0, P.iron);
    for (const side of [-1, 1]) {
        for (const end of [-1, 1]) cylinder(pad, .016, .01, side * .081, .005, end * .041, P.dark);
    }
    bake(pad);
    const slide = toolSlide(x, P.ocean, 2.229, 0);
    const ticket = group(motion);
    box(ticket, .26, .003, .17, 0, -.002, 0, P.cream);
    tile(ticket, .26, .17, 0, 0, printedLabel, 0);
    bake(ticket);
    return u => {
        const length = ease(.592, .632, u);
        let tip;
        if (u < .65) tip = moveBetween(park, pick, u, .623, .649);
        else if (u <= .736) tip = liftSlide(pick, place, u, .65, .736, 1.559, .259);
        else tip = liftSlide(place, park, u, .741, .846, 1.656, .344);
        slide(tip.clone().add(V(0,.154,0)));
        pad.position.set(x + tip.x, tip.y, tip.z);
        ticket.visible = u > .592 && u < SEALED;
        ticket.scale.z = Math.max(.001, length);
        if (u < .65) ticket.position.set(x + feedX, feedY, mouth + length * .085);
        else if (u < .736) ticket.position.set(x + tip.x, tip.y - .001, tip.z);
        else ticket.position.set(x + place.x, top + .004, place.z);
    };
}
function buildPacking() {
    const x = X[4];
    const bay = group(hallPermanent, x, 0, 0);
    deckCabinet(bay, -.068, .966, -1.506, 2.717, 1.012, 4, P.steel);
    for (const side of [-1, 1]) {
        const sx = side > 0 ? 1.598 : -1.364;
        box(bay, .113, 2.374, .119, sx, 1.18, -.356, P.iron);
        box(bay, .122, .866, .137, sx, .451, -.356, P.gold);
        box(bay, .124, .103, .358, sx, 2.241, -.257, P.iron);
        box(bay, .135, .125, .148, sx, 2.253, -.147, P.orange);
    }
    for (let j = 0; j < 7; j++) {
        box(bay, 1.192, .039, .765, -.658, .989 + .042 * j, -1.436, j % 2 ? P.carton : P.woodHi);
    }
    box(bay, 2.816, .18, .171, 0, 2.245, -.138, P.edge, .016);
    box(bay, 2.771, .055, .032, 0, 2.237, -.053, metal(P.steel));
    box(bay, 2.891, .241, .223, 0, 2.459, -.161, P.ocean, .022);
    sign(bay, '05  /  PACKING', 1.92, .181, 0, 2.461, -.039);
    rect(bay, .334, .083, -1.179, 2.453, -.039, stripes);
    rect(bay, .334, .083, 1.179, 2.453, -.039, stripes);
    stacklight(bay, -1.328, 2.585, -.156);
    monitor(bay, .657, 1.441, -1.275, -.199, 1.164);
    const tape = tapeApplicator(x);
    const label = labelApplicator(x, bay);
    bake(bay);
    const helper = humanoid(x, -.336, 4, P.gold, {'-1':V(-.83,.13,-.181), 1:V(.83,.13,-.181)});
    const carrier = carriers[4];
    carrier.shoe.scale.z = .968;
    const {blank, hinge, lip, sides, lids, ends, dust} = foldingCarton(x);
    const closed = carton(motion, x, CARTON_Y, LINE_Z);
    animations.push((phase,t) => {
        const present = !failed(Math.floor(t) + 1);
        const u = present ? phase : 0;
        const sealed = u >= SEALED;
        blank.visible = carrier.root.visible = carrier.shoe.visible = present && !sealed;
        closed.visible = present && sealed;
        closed.position.x = carrier.holder.position.x;
        const hands = [];
        for (const [i,side] of [-1,1].entries()) {
            const up = ease(.009 + i * .014, .11 + i * .022, u);
            const short = ease(.134 + i * .012, .19 + i * .015, u);
            const fold = HALF * ease(.207 + .013 * i, .314 + .013 * i, u);
            sides[i].rotation.z = -side * HALF * (1 - up);
            lids[i].rotation.z = side * fold;
            ends[i].rotation.x = side * HALF * (1 - ease(.017 + .008 * i, .114 + i * .008, u));
            dust[i].rotation.x = -side * HALF * short;
            // Track a contact point on the outer face of each moving lid.
            const tx = hinge - .341 * Math.sin(fold) + .062 * Math.cos(fold);
            const ty = CARTON_Y + lip + .341 * Math.cos(fold) + .0115 * Math.sin(fold);
            const touch = V(x + side * tx, ty, .598);
            const rest = V(x + side * .598, 1.242, .102);
            let hand;
            if (u < .207) hand = moveBetween(rest, touch, u, .045, .205, .09);
            else if (u <= .329) hand = touch;
            else hand = liftSlide(touch, rest, u, .33, .405, 1.573, .22);
            hands.push(hand);
        }
        helper(t, hands[0], hands[1], .319 * windowed(u, .605, .671, .824, .94), .549);
        tape(u);
        label(u);
    });
}


// Quality decisions are latched before the hand-off and never rewritten by the UI.
function failed(serial) {
    return state.failed.has(serial);
}
function passedBefore(serial) {
    return M.passedBefore(state.failed, serial);
}
function nextDecision(mode) {
    state.qcNext = mode;
    for (const button of document.querySelectorAll('[data-qc]')) {
        setButton(button, button.dataset.qc === mode);
    }
}
function stackCount(t) {
    // Number of accepted boxes placed, excluding pallets that have left the station.
    const through = Math.floor(t - SETDOWN) + 1;
    return passedBefore(through) - 4 * state.routes.length;
}
function routeFor(batch) {
    return M.routeFor(state.routes, state.mode, batch);
}
function updateDispatch() {
    // An override (Pass / Fail) applies to one test only; reset the buttons once it is used.
    if (M.updateDispatch(state)) nextDecision('auto');
}
function transportAt(t) {
    const batch = state.routes.length - 1;
    const age = batch < 0 ? 5 : t - state.departures[batch];
    const store = routeFor(batch) === 'store';
    const across = windowed(age, 0, .384, 2.31, 2.724);
    const along = windowed(age, .397, store ? 1.237 : .724, store ? 1.46 : 1.822, 2.293);
    const out = store ? 0 : windowed(age, .728, 1.278, 1.36, 1.828);
    const lift = windowed(age, -.031, .078, 1.2, 1.383);
    const x = mix(PALLET_X, AISLE_X, across) + out * 4.158;
    const z = mix(PALLET_Z, store ? RACK_Z : EXIT_Z, along);
    return {batch, age, store, x, z, lift};
}

function amr(parent, wide, code, color) {
    const base = group(parent);
    const width = wide ? 1.687 : 1.057;
    const depth = wide ? .761 : .786;
    const bottom = group(base);
    contact(bottom, width * 1.43, depth * 1.624, 0, .02);
    box(bottom, width - .106, .153, depth - .061, 0, .129, 0, P.dark, .049);
    box(bottom, width, .171, depth, 0, .222, 0, color, .061);
    box(bottom, width - .04, .039, depth - .05, 0, .311, 0, P.ink, .013);
    for (const side of [-1, 1]) {
        for (const d of [-1, 1]) {
            cylinder(bottom, .093, .064, side * (width * .5 - .211), .103, d * (depth * .5 - .027), P.wheel, 'z', 16);
            cylinder(bottom, .058, .069, side * (width * .5 - .211), .103, d * (depth * .5 - .025), P.edge, 'z', 16);
            box(bottom, .077, .056, .222, side * (width * .5 - .013), .204, d * .219, P.dark, .012);
            box(bottom, .015, .029, .123, side * (width * .5 + .034), .208, d * .222, side === 1 ? GLOW.white : GLOW.red);
        }
        box(bottom, .375, .099, .028, 0, .19, side * (depth * .5 - .005), P.ink, .013);
        box(bottom, .276, .028, .03, 0, .209, side * (depth * .5), GLOW.mint);
        cylinder(bottom, .064, .051, side * (width / 2 - .14), .352, .002, P.iron);
        cylinder(bottom, .068, .031, side * (width / 2 - .14), .38, .002, GLOW.blue);
    }
    sign(bottom, code, .328, .092, 0, .258, depth / 2 + .01, '#1f2732');
    bake(bottom);
    const top = group(base);
    box(top, width - .264, .061, depth - .063, 0, -.029, 0, P.iron, .016);
    for (const side of [-1, 1]) {
        box(top, .127, .028, depth - .078, side * (width * .5 - .274), -.007, 0, P.steel);
    }
    bake(top);
    top.position.y = .391;
    return {base, top};
}
function buildFeederTraffic() {
    const bots = [];
    for (let j = 0; j < 3; j++) {
        const bot = amr(motion, false, 'AMR ' + pad(j + 1), j === 1 ? P.turquoise : P.gold);
        const load = group(bot.base);
        crate(load, .706, .285, .59, 0, .397, -.001, j === 1 ? P.blue : P.ocean, j !== 1);
        if (j === 2) {
            for (const s of [-1, 1]) {
                cylinder(load, .121, .076, s * .154, .714, 0, P.orange, 'y', 18);
                cylinder(load, .072, .087, s * .154, .719, 0, P.iron, 'y', 18);
            }
        }
        bake(load);
        bots.push(bot);
    }
    const { midX, midZ, halfRun, r } = LOOP;
    const leftX = midX - halfRun, rightX = midX + halfRun;
    const run = halfRun * 2, turn = PI * r, perimeter = 2 * (run + turn);
    animations.push((u, t) => {
        bots.forEach(({base}, i) => {
            const s = mod((t - INITIAL) * 6.14 + i * perimeter / 3 + 2.711, perimeter);
            let x, z, angle;
            if (s < run) {
                x = leftX + s;
                z = midZ - r;
                angle = 0;
            } else if (s < run + turn) {
                const a = (s - run) / r;
                x = rightX + Math.sin(a) * r;
                z = midZ - Math.cos(a) * r;
                angle = -a;
            } else if (s < run * 2 + turn) {
                x = rightX - (s - run - turn);
                z = midZ + r;
                angle = -PI;
            } else {
                const a = (s - 2 * run - turn) / r;
                x = leftX - Math.sin(a) * r;
                z = midZ + Math.cos(a) * r;
                angle = -PI - a;
            }
            base.position.set(x, 0, z);
            base.rotation.y = angle;
        });
    });
}
function buildWarehouse() {
    const shelf = group(hallPermanent, 0, 0, RACK_Z);
    const levels = [.448, 1.852, 3.256];
    for (let i = 0; i <= 4; i++) {
        const x = 1.30 + i * 2.70;
        for (const edge of [-1, 1]) {
            box(shelf, .122, 4.593, .125, x, 2.306, edge * .784, P.marine);
            box(shelf, .228, .235, .245, x, .129, edge * .784, P.gold);
            box(shelf, .139, .206, .142, x, 4.495, edge * .783, P.steel);
        }
        for (let k = 0; k < 3; k++) {
            const z = k % 2 ? .783 : -.783;
            bar(shelf, V(x, levels[k], z), V(x, levels[k] + 1.309, -z), .053, .046, P.edge);
            box(shelf, .148, .116, 1.593, x, levels[k] - .083, 0, P.marine);
        }
    }
    for (let j = 0; j < 4; j++) {
        const x = 2.65 + j * 2.7;
        contact(shelf, 4.46, 3.42, x, 0);
        for (const [k, level] of levels.entries()) {
            const inlet = j === 3 && k === 0;
            if (inlet) {
                for (const side of [-1, 1]) {
                    box(shelf, .213, .127, 2.388, x + 1.003 * side, level - .067, -.201, P.orange);
                    box(shelf, .076, .052, 2.381, x + 1.094 * side, level, -.211, GLOW.mint);
                }
                continue;
            }
            box(shelf, 2.58, .071, 1.571, x, level - .053, 0, P.edge);
            for (const side of [-1, 1]) {
                box(shelf, 2.619, .146, .097, x, level - .073, side * .784, P.orange);
            }
            box(shelf, .324, .111, .014, x, level - .071, .841, P.cream);
            sign(shelf, `${j + 1}.${k + 1}`, .276, .089, x, level - .071, .857, '#192739');
            if (j === 0 && k === 1) {
                pallet(shelf, x, level, 0);
                for (const side of [-1, 1]) crate(shelf, .869, .43, .792, x + side * .479, level + .202, 0, P.ocean);
            } else if (j !== 2 || k !== 2) {
                loadedPallet(shelf, x, level, 0, j === 1 && k === 2 ? 1 : 2);
            } else {
                for (let n = 0; n < 2; n++) pallet(shelf, x, level + n * .201, 0);
            }
        }
        box(shelf, 2.59, .181, .168, x, 4.404, .722, P.marine);
        sign(shelf, 'R – ' + pad(j + 1), .686, .155, x, 4.402, .817);
    }
    box(shelf, 2.481, 1.473, .067, AISLE_X, .802, -1.334, P.dark);
    box(shelf, 2.35, .11, .138, AISLE_X, 1.621, .79, P.ink);
    box(shelf, 1.92, .052, .044, AISLE_X, 1.574, .869, GLOW.mint);
    sign(shelf, 'STORAGE IN', 1.529, .123, AISLE_X, 1.648, .871, '#c3fff4');
    bake(shelf);
    for (const x of [9.343, 12.165]) bollard(hallPermanent, x, -4.042);
    const shipping = group(exterior, 12.32, 0, EXIT_Z);
    for (const side of [-1, 1]) {
        const z = side * 1.341;
        box(shipping, .507, 2.797, .278, 0, 1.398, z, P.iron, .045);
        box(shipping, .557, .338, .44, 0, .169, z, P.dark);
        box(shipping, .079, 2.444, .114, -.259, 1.51, z, P.gold);
        box(shipping, .081, .127, .157, -.268, 2.095, z, GLOW.green);
        bollard(shipping, -.581, z - side * .018);
        box(shipping, .89, 2.543, .081, .283, 1.271, z, P.edge);
        for (let j = 0; j < 4; j++) {
            box(shipping, .099, .169, .168, -.255, .518 + j * .394, z, P.dark);
        }
    }
    box(shipping, .851, .446, 2.977, 0, 2.96, 0, P.iron, .033);
    box(shipping, .88, .101, 3.014, 0, 3.211, 0, P.gold);
    box(shipping, .411, .046, 2.412, -.117, 2.711, 0, GLOW.white);
    sign(shipping, 'DOCK  01', 1.897, .37, -.434, 2.967, 0, '#f1f8fc', null, -HALF);
    sign(shipping, '01', .552, .316, 0, 2.953, 1.497, '#f4f5de');
    sign(shipping, 'SHIPPING', 1.572, .324, -1.361, .014, .123, '#ffdf81', null, -HALF, true);
    // The dark loading area beyond the threshold hides the pallet
    // only after it crosses the dock seal.
    box(shipping, .041, 2.646, 2.676, .722, 1.326, 0, 0x101c2a);
    box(shipping, .774, .039, 2.522, .349, .017, 0, P.iron);
    for (const side of [-1, 1]) {
        box(shipping, .676, 2.662, .103, .389, 1.326, side * 1.277, P.ink);
        box(shipping, .051, .021, 2.334, .646, side < 0 ? .316 : 2.42, 0, P.ocean);
        box(shipping, .549, .081, .062, .362, 2.296, side * 1.206, GLOW.white);
        box(shipping, .614, .048, .049, .363, .061, side * .76, P.steel);
    }
    bake(shipping);
    const door = group(motion, 12.467, 2.733, EXIT_Z);
    box(door, .124, 2.718, 2.505, 0, -1.36, 0, P.edge);
    for (let j = 0; j < 15; j++) {
        box(door, .119, .154, 2.526, -.026, -.095 - j * .179, 0, P.steel);
    }
    rect(door, 2.457, .129, -.098, -2.613, 0, stripes, 0, -HALF);
    bake(door);
    animations.push((u, t) => {
        const trip = transportAt(t);
        door.scale.y = trip.batch >= 0 && !trip.store ? 1 - .994 * windowed(trip.age, .25, .68, 1.851, 2.203) : 1;
    });
}

const STAND = .477;
const SETDOWN = .655;
const layerIndex = slot => Math.floor(slot / 2);
const laneOffset = slot => slot % 2 === 0 ? -.535 : .535;
function stackPoint(slot) {
    return V(PALLET_X + laneOffset(slot), STAND + .201 + layerIndex(slot) * BOX_H, PALLET_Z);
}
function buildPalletizing() {
    const table = group(hallPermanent);
    for (const side of [-1, 1]) {
        const z = PALLET_Z + .482 * side;
        box(table, 4.948, .152, .113, 6.623, .393, z, P.iron);
        box(table, 4.929, .018, .094, 6.617, .468, z, metal(P.steel));
        for (let j = 0; j < 5; j++) {
            const x = 4.252 + 1.178 * j;
            box(table, .096, .34, .096, x, .178, z, P.edge);
        }
    }
    const feedX = 5.334;
    const magazine = group(motion, feedX, STAND, PALLET_Z);
    for (let j = 0; j < 3; j++) pallet(magazine, 0, j * .204, 0);
    bake(magazine);
    for (const side of [-1, 1]) {
        for (const edge of [-1, 1]) {
            box(table, .082, 1.524, .103, feedX + edge * 1.124, .775, PALLET_Z + side * .606, P.gold);
        }
        box(table, .113, .082, 1.318, feedX + side * 1.124, 1.534, PALLET_Z, P.gold);
    }
    contact(table, 3.234, 2.317, feedX, PALLET_Z);
    box(table, .936, .208, .077, feedX, .352, PALLET_Z + .536, P.ink);
    sign(table, 'PALLETS', .831, .16, feedX, .352, PALLET_Z + .585);
    guard(table, 8.968, -.149, 1.451);
    guard(table, 6.899, -.21, 1.27);
    bake(table);
    const swing = palletRobot();
    const transfer = amr(motion, true, 'AMR 04', P.orange);
    const scissor = group(transfer.base);
    for (const side of [-1, 1]) {
        for (const edge of [-1, 1]) {
            bar(scissor, V(edge * .469, 0, side * .24), V(-edge * .469, .131, side * .24), .052, .05, P.gold);
        }
    }
    bake(scissor);
    scissor.position.y = .335;
    const activeBox = carton(motion, X[5], CARTON_Y, LINE_Z);
    const units = [];
    for (let j = 0; j < 2; j++) {
        const base = group(motion);
        pallet(base, 0, 0, 0);
        const boxes = [];
        for (let k = 0; k < 4; k++) {
            boxes.push(carton(base, laneOffset(k), .201 + layerIndex(k) * BOX_H, 0));
        }
        const wrap = group(base);
        box(wrap, BOX_W * 2 + .111, BOX_H * 2 + .008, BOX_D + .04, 0, .205 + BOX_H, 0, film);
        for (const side of [-1, 1]) {
            box(wrap, .038, BOX_H * 2 + .157, BOX_D + .044, .828 * side, .135 + BOX_H, 0, P.ocean);
        }
        bake(wrap);
        units.push({base, boxes, wrap});
    }
    animations.push((u, t) => {
        const serial = Math.floor(t);
        const empty = failed(serial);
        const slot = passedBefore(serial) % 4;
        const batch = state.routes.length;
        const goal = stackPoint(slot);
        const start = V(X[5], CARTON_Y, LINE_Z);
        const horizontal = ease(.273, .524, u);
        const carried = start.clone().lerp(goal, horizontal);
        carried.y = mix(start.y, 1.738, ease(.144, .299, u)) - (1.738 - goal.y) * ease(.517, SETDOWN, u);
        activeBox.position.copy(carried);
        activeBox.visible = !empty && u < SETDOWN;
        // Grip the top of the carton, lift, place, then return empty.
        const wrist = carried.clone();
        wrist.y += BOX_H + (1 - ease(.008, .145, u)) * .456;
        if (u > SETDOWN) {
            const progress = ease(.749, .978, u);
            wrist.lerp(start.clone().add(V(0, BOX_H, 0)), progress);
            wrist.y += (1.75 - goal.y) * windowed(u, SETDOWN, .767, .817, .998) + .456 * ease(.798, .999, u);
        }
        if (empty) wrist.copy(start).add(V(0, BOX_H + .456, 0));
        swing(wrist);
        // The magazine holds back the upper stack during release.
        const feedPhase = transportAt(t).age;
        magazine.position.y = STAND + .204 * windowed(feedPhase, 0, .048, .423, .531);
        const trip = transportAt(t);
        transfer.base.position.set(trip.x, 0, trip.z);
        transfer.base.visible = trip.x < 13.531;
        transfer.top.position.y = .391 + .17 * trip.lift;
        scissor.scale.y = .174 + 1.273 * trip.lift;
        // Two live pallets: one on the stand and one in transit.
        for (const [j, unit] of units.entries()) {
            const leftStation = j !== batch % 2;
            const id = leftStation ? batch - 1 : batch;
            const age = trip.age;
            const phase = age + RELEASE - 1;
            const destination = routeFor(id);
            const inRack = leftStation && destination === 'store' && age >= DROP;
            const visible = id >= 0 && (leftStation ? age < (destination === 'store' ? 3.438 : DROP) : phase >= -.174);
            unit.base.visible = visible;
            if (!visible) continue;
            const count = leftStation ? 4 : stackCount(t);
            unit.boxes.forEach((box, i) => { box.visible = i < count; });
            unit.wrap.visible = leftStation || (count === 4 && u >= .675);
            unit.wrap.scale.y = leftStation ? 1 : Math.max(.019, ease(.663, .778, u));
            if (inRack) {
                const slide = ease(2.613, 3.433, age);
                unit.base.position.set(AISLE_X, .448, RACK_Z - slide * 1.913);
                unit.base.visible = unit.base.position.z > -6.458;
            } else if (leftStation) {
                const lift = age > 1.25 ? Math.max(.448, .391 + .17 * trip.lift) : Math.max(STAND, .391 + .17 * trip.lift);
                unit.base.position.set(trip.x, lift, trip.z);
                unit.base.visible = trip.x < 13.786;
            } else {
                const pos = mix(feedX, PALLET_X, ease(-.174, .235, phase));
                unit.base.position.set(pos, STAND, PALLET_Z);
            }
        }
    });
}


// Camera positions in hall coordinates and phase boundaries in plant cycles.
const views = [
    {name:'Overview'},
    {name:'Frames', title:'Carbon cutting',
        detail:'The industrial laser traces four arm profiles in a carbon sheet. For cured carbon/epoxy, CNC routing is more common because heat can damage the resin.',
        target:[-10.10, 1.21, .791], eye:[1.061, 1.564, 2.225],
        pin:[-10.10, .891, 1.608], low:true,
        steps:[[.066,'Secure the sheet'],[.532,'Cut arm profiles'],[.63,'Lift scrap grid'],[.744,'Load the frame jig']]},
    {name:'Electronics', title:'PCB soldering',
        detail:'H-01 loads the board, clears the soldering area and waits for the tip to park. It then places the board in the frame.',
        target:[-6.237, 1.24, .382], eye:[.785, 1.532, 2.654],
        pin:[-6.10, .904, 1.586], low:true,
        steps:[[.151,'Load the PCB'],[.229,'Withdraw gripper'],[.475,'Solder contacts'],[.559,'Park the iron'],[.746,'Install the PCB'],[.805,'Release the carrier']]},
    {name:'Assembly', title:'Final assembly',
        detail:'H-03 seats the motors and retracts its fixture. H-02 then installs the camera stack. Each robot fits the propellers on its own side.',
        target:[-2.22, 1.295, .613], eye:[.566, 2.021, 3.144],
        pin:[-2.22, .912, 1.608], low:true,
        steps:[[.162,'Place motors'],[.29,'Clear the fixture'],[.467,'Fit camera and deck'],[.591,'Pick up propellers'],[.724,'Seat propellers'],[.818,'Retract grippers']]},
    {name:'Inspection', title:'Quality gate',
        detail:'Green units continue to packing. The transfer robot lifts failed units onto the red rework line. Override the next test below.',
        target:[1.392, 1.322, .191], eye:[-1.613, 2.371, 3.472],
        pin:[1.30, .917, 1.602], low:true,
        steps:[[.176,'Scan the frame'],[QC_TIME,'Spin test'],[.715,'Pass · release']]},
    {name:'Packing', title:'Fold, tape & label',
        detail:'The short flaps fold in first. H-04 closes the lid, a roller tapes the seam and a vacuum pad applies the printed shipping label.',
        target:[4.572, 1.288, .709], eye:[-1.014, 1.814, 2.68],
        pin:[4.57, .923, 1.607], low:true,
        steps:[[.132,'Raise the carton'],[.205,'Fold dust flaps'],[.327,'Close the lid'],[.397,'Position tape head'],[.555,'Roll sealing tape'],[.592,'Trim the tape'],[.67,'Print shipping label'],[.736,'Apply label'],[.812,'Release carton']]},
    {name:'Palletizing', title:'Palletizing',
        detail:'A vacuum arm stacks four sealed cartons in two layers. A mobile robot collects each full pallet.',
        target:[8.066, 1.34, 1.967], eye:[-1.681, 3.064, 6.206],
        pin:[7.908, .991, 3.738], low:true,
        steps:[[.142,'Grip box'],[.524,'Lift and swing'],[SETDOWN,'Set down'],[.785,'Release'],[1,'Return']]},
    {name:'Storage', title:'Storage rack',
        detail:'The mobile robot lowers the pallet onto the rails in the right-hand bay. The flow rack moves it into reserve storage.',
        target:[9.286, 1.672, -4.247], eye:[2.076, 3.023, 7.542],
        pin:[7.76, 4.491, -4.612]},
    {name:'Shipping', title:'Shipping dock',
        detail:'Dock 01 opens for the next outbound load. After delivery, the mobile robot returns empty to the palletizer.',
        target:[11.586, 1.398, 4.772], eye:[-5.733, 2.486, 3.48],
        pin:[12.26, 3.082, 5.177]}
];
const pinElements = [], tabs = [];
let markerTransform = null;
const fitPoints = [];
for (const x of [-13.22, 13.22]) {
    fitPoints.push(V(x, -.42, 7.16), V(x, -.42, -7.11), V(x, 5, -7.08));
}
fitPoints.push(V(12.88, 3.33, 6.932), V(-13.04, 4.16, -.22));
let cameraMove = null, lastFrameMs = 0, lastShadow = -100;
let pxWidth = 1, pxHeight = 1;
let toastTimer = 0;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
function toast(text, ms = 2250) {
    clearTimeout(toastTimer);
    byId('toast').textContent = text;
    byId('toast').classList.add('shown');
    toastTimer = setTimeout(() => byId('toast').classList.remove('shown'), ms);
}
function buildNavigation() {
    const list = byId('stationList');
    for (let index = 0; index < views.length; index++) {
        const view = views[index];
        const tab = document.createElement('button');
        tab.innerHTML = index ? `<span class="num">${pad(index)}</span>${view.name}` :
            '<svg><use href="#i-home"/></svg>Overview';
        tab.title = (view.title || view.name) + ` (${index})`;
        tab.onclick = () => chooseView(index);
        list.append(tab);
        tabs.push(tab);
        if (!index) {
            const divider = document.createElement('i');
            divider.className = 'divider';
            list.append(divider);
            continue;
        }
        const button = document.createElement('button');
        button.innerHTML = `<span>${pad(index)}</span><em>${view.name}</em>`;
        button.setAttribute('aria-label', view.title);
        button.title = view.title;
        button.className = view.low ? 'pin low' : 'pin';
        button.onclick = () => chooseView(index);
        byId('markers').append(button);
        pinElements.push({button, point:V(...view.pin), low:view.low});
    }
}
function refreshMarkers() {
    const panel = byId('markers');
    panel.hidden = !state.signs || state.station !== 0 || state.product;
    if (panel.hidden) {
        markerTransform = null;
        return;
    }
    const projectionId = [pxWidth, pxHeight, state.top, ...camera.matrixWorld.elements].join(';');
    if (markerTransform === projectionId) return;
    markerTransform = projectionId;
    const positions = [];
    for (const {button, point, low} of pinElements) {
        const projected = point.clone().project(camera);
        const x = (projected.x + 1) * pxWidth * .5;
        const y = (1 - projected.y) * pxHeight * .5;
        const underside = Boolean(low) && !state.top;
        const stem = pxWidth < 700 ? 13 : 16;
        const w = button.offsetWidth || 42;
        const h = button.offsetHeight || 32;
        const left = Math.round(x - w / 2);
        let top = Math.round(y + (underside ? stem : -stem - h));
        let overlap = positions.some(q => Math.abs(q.x - left) < Math.max(q.w, w) + 4 && Math.abs(q.y - top) < h + 4);
        if (overlap) top += underside ? h + 7 : -h - 7;
        const oob = projected.z > 1 || projected.z < 0 || left < 4 || left + w > pxWidth - 4 ||
            top < 6 || top + h > pxHeight - 4 || (top < 62 && left + w > pxWidth - 158);
        if (oob || positions.some(q => q.x < left + w && q.x + q.w > left && Math.abs(q.y - top) < h + 2)) {
            button.style.visibility = 'hidden';
            continue;
        }
        button.style.visibility = 'visible';
        button.classList.toggle('low', underside);
        button.style.transform = `translate3d(${left}px,${top}px,0)`;
        button.style.setProperty('--stem', `${Math.round(stem + (overlap ? h + 7 : 0))}px`);
        positions.push({x:left, y:top, w});
    }
}
function overviewView(top) {
    const normal = (top ? V(0, 1, .006) : V(.203, .841, 1.316)).normalize();
    const right = AXIS_Y.clone().cross(normal).normalize();
    const up = normal.clone().cross(right);
    const factor = Math.tan(camera.fov * PI / 360);
    const target = V(0, .969, .17);
    let distance = 0;
    const padding = pxWidth < 730 ? .954 : .931;
    for (let step = 0; step < 5; step++) {
        distance = 0;
        for (const p of fitPoints) {
            const delta = p.clone().sub(target);
            const size = Math.max(Math.abs(delta.dot(right)) / camera.aspect / padding,
                Math.abs(delta.dot(up)) / (top ? .92 : .899));
            distance = Math.max(distance, delta.dot(normal) + size / factor);
        }
        const coords = fitPoints.map(p => {
            const delta = p.clone().sub(target);
            const depth = distance - delta.dot(normal);
            return {x:delta.dot(right) / depth, y:delta.dot(up) / depth};
        });
        const halfMean = values => (Math.max(...values) + Math.min(...values)) * .5;
        target.addScaledVector(right, halfMean(coords.map(p => p.x)) * distance);
        target.addScaledVector(up, halfMean(coords.map(p => p.y)) * distance);
    }
    controls.maxDistance = Math.max(80, distance * 1.7);
    return {target, position:target.clone().addScaledVector(normal, distance)};
}
function desiredView() {
    if (state.product) {
        const target = V(0, .083 + .052 * state.spread, 0);
        const scale = (1 + .364 * state.spread) * Math.max(1, 1.28 / camera.aspect);
        const direction = state.top ? V(0, 1.84, .014) : V(.968, .815, 1.229);
        return {target, position:target.clone().addScaledVector(direction, scale)};
    }
    if (!state.station) return overviewView(state.top);
    const view = views[state.station];
    const target = V(...view.target);
    const offset = V(...view.eye);
    if (state.top) offset.set(0, Math.max(offset.length() * 1.32, 4.89), .012);
    const scale = Math.max(1, (state.station >= 6 ? 1.41 : 1.174) / camera.aspect);
    offset.multiplyScalar(scale);
    if (pxWidth <= 660) {
        target.y += .032 * offset.length();
    } else {
        const right = AXIS_Y.clone().cross(offset).normalize();
        target.addScaledVector(right, -.051 * offset.length());
    }
    return {target, position:target.clone().add(offset)};
}
function cameraTo(view, seconds = .84) {
    const {target, position} = view;
    cameraMove = null;
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = true;
    if (seconds <= .001 || reduceMotion) {
        camera.position.copy(position);
        controls.target.copy(target);
        controls.update();
        return;
    }
    cameraMove = {
        age:0, seconds, startPos:camera.position.clone(), startLook:controls.target.clone(),
        endPos:position, endLook:target,
        lift:Math.min(2.36, camera.position.distanceTo(position) * .095)
    };
}
function moveCamera(dt) {
    if (cameraMove) {
        const move = cameraMove;
        move.age += dt;
        const f = ease(0, move.seconds, move.age);
        camera.position.lerpVectors(move.startPos, move.endPos, f);
        camera.position.y += Math.sin(f * PI) * move.lift;
        controls.target.lerpVectors(move.startLook, move.endLook, f);
        if (f >= 1) cameraMove = null;
    }
    controls.autoRotate = state.product && state.rotate && !cameraMove;
    controls.autoRotateSpeed = 1.228;
    controls.update(dt);
    camera.updateMatrixWorld();
    if (!state.product) {
        const showBack = camera.position.z > -6.67 || camera.position.y > 7;
        const showSide = camera.position.x > -12.57 || camera.position.y > 6;
        const showGate = camera.position.x < 12.61 || camera.position.y > 6.81;
        if (backWall.visible !== showBack || sideWall.visible !== showSide || exterior.visible !== showGate) markShadow();
        backWall.visible = showBack;
        sideWall.visible = showSide;
        exterior.visible = showGate;
    }
}
function setButton(button, selected) {
    button.classList.toggle('on', selected);
    button.setAttribute('aria-pressed', String(selected));
}
function refreshViewUI() {
    const selected = state.station;
    const current = views[selected];
    byId('station').hidden = !selected;
    byId('cutControl').hidden = selected !== 1;
    byId('qcControl').hidden = selected !== 4;
    byId('activeNote').hidden = selected !== 0;
    byId('signs').hidden = selected !== 0;
    setButton(byId('signs'), state.signs);
    setButton(byId('plan'), state.top);
    setButton(byId('toggleTour'), state.tour);
    document.body.classList.toggle('in-tour', state.tour);
    byId('tourText').innerHTML = state.tour ? 'End tour' : '<span class="wide">Factory </span>Tour';
    tabs.forEach((tab, i) => setButton(tab, i === selected));
    const nav = byId('stationList');
    const next = tabs[selected];
    if (next && nav.scrollWidth > nav.clientWidth) {
        nav.scrollTo({left:next.offsetLeft + next.clientWidth / 2 - nav.clientWidth / 2, behavior:'smooth'});
    }
    if (!selected) return;
    byId('stageNumber').textContent = (state.tour ? 'TOUR  /  ' : 'STATION  ') + pad(selected);
    byId('stageName').textContent = current.title;
    const cnc = selected === 1 && state.cut === 'cnc';
    byId('stageDescription').textContent = cnc ?
        'A rotating cutter profiles the cured carbon sheet. A dust shoe follows the tool. The trimmed arms then move into the frame jig.' : current.detail;
    byId('stageName').textContent = selected === 1 ? (cnc ? 'CNC routing' : 'Laser cutting') : current.title;
}
function chooseView(index, guided = false, duration = .87) {
    if (!guided) state.tour = false;
    state.station = index;
    state.top = false;
    refreshViewUI();
    cameraTo(desiredView(), duration);
}
function tourCamera() {
    if (!state.tour) return;
    const serial = state.tourSlot;
    const assemblyAge = state.time - serial + 5;
    let wanted = clamp(Math.floor(assemblyAge + .273) + 1, 1, 6);
    if (failed(serial)) {
        wanted = 4;
        if (assemblyAge >= 4.73) {
            chooseView(0);
            toast(jobId(serial) + ' redirected to rework · Tour complete');
            return;
        }
    } else if (assemblyAge >= 5) {
        const batch = Math.floor(passedBefore(serial) / 4);
        const dispatch = state.departures[batch] ?? Infinity;
        if (state.time > dispatch + .147) wanted = routeFor(batch) === 'store' ? 7 : 8;
        if (state.time > dispatch + DROP + .384) {
            chooseView(0);
            toast(jobId(serial) + ' delivered · Tour complete');
            return;
        }
    }
    if (wanted !== state.station) {
        const travelSeconds = wanted <= 6 ? 2.273 : 2.608;
        chooseView(wanted, true, Math.min(3.65, travelSeconds / state.rate));
    }
}
function toggleTour() {
    if (state.tour) {
        chooseView(0);
        return;
    }
    state.tour = true;
    state.tourSlot = Math.floor(state.time) + 5 + (mod(state.time) > .74 ? 1 : 0);
    state.tourStart = state.tourSlot - 5;
    if (!state.playing) togglePause();
    chooseView(1, true);
    toast('Factory tour · JM-' + pad(state.tourSlot + 1, 4));
}
function resize(align = true) {
    pxWidth = Math.max(1, stage.clientWidth);
    pxHeight = Math.max(1, stage.clientHeight);
    const ratio = Math.max(.84, Math.min(window.devicePixelRatio || 1, 1.8, Math.sqrt(3200000 / (pxWidth * pxHeight))));
    renderer.setPixelRatio(ratio);
    renderer.setSize(pxWidth, pxHeight, false);
    camera.aspect = pxWidth / pxHeight;
    camera.fov = state.product ? 32 : 34;
    camera.near = state.product ? .01 : .2;
    camera.far = state.product ? 18 : 160;
    camera.updateProjectionMatrix();
    markerTransform = null;
    if (align) cameraTo(desiredView(), 0);
    markShadow();
}



// Controls and counters share a single timeline.
function writeText(id, text) {
    const element = byId(id);
    if (element.textContent !== text) element.textContent = text;
}
function currentStep(u, index) {
    const transitions = views[index].steps;
    if (!transitions) return '';
    const step = transitions.find(([end]) => u < end);
    return step ? step[1] : 'Transfer';
}
function telemetry() {
    const t = state.time;
    const u = mod(t);
    const c = Math.floor(t);
    const time = Math.floor(state.seconds);
    writeText('clock', `${pad(Math.floor(time / 3600))}:${pad(Math.floor(time / 60) % 60)}:${pad(time % 60)}`);
    const packedThrough = Math.floor(t - SEALED) + 2;
    writeText('cartons', pad(passedBefore(packedThrough)));
    writeText('rejects', pad(state.failed.size));
    byId('rejects').parentElement.classList.toggle('hasRework', state.failed.size > 0);
    writeText('stored', pad(state.stored));
    writeText('shipped', pad(state.shipped));
    const trip = transportAt(t);
    const transit = trip.batch >= 0 && trip.age < DROP;
    const destination = trip.store ? 'Storage' : 'Shipping';
    const currentBatch = state.routes.length;
    const batchCode = i => 'P-' + pad(i + 1, 3);
    const count = stackCount(t);
    if (transit) {
        writeText('lotMessage', `${batchCode(trip.batch)} → ${destination}`);
        writeText('lotStatus', 'AMR 04');
    } else {
        writeText('lotMessage', `Pallet ${batchCode(currentBatch)}`);
        writeText('lotStatus', `${count} / 4`);
    }
    const index = state.station;
    if (!index) return;
    let progress = u, action, unit, verdict = 'normal';
    if (index <= 6) {
        const id = c + 6 - index;
        action = currentStep(u, index);
        unit = jobId(state.tour ? state.tourSlot : id);
        if (index === 1 && u > .066 && u < .532) action = state.cut === 'laser' ? 'Laser profiling' : 'CNC routing';
        if (index === 4) {
            writeText('qcSerial', jobId(state.checked + 1));
            const followRework = state.tour && failed(state.tourSlot) && state.tourSlot < id;
            if (followRework) {
                action = 'Fail · rework bay';
                verdict = 'fail';
            } else if (failed(id)) {
                verdict = 'fail';
                action = u < .548 ? 'Fail · pick up' : u < .8 ? 'Fail · divert' : 'Fail · rework';
            } else if (id <= state.checked) {
                verdict = 'pass';
                action = 'Pass · to packing';
            } else {
                verdict = 'pending';
            }
        }
        if (index === 5 && failed(id)) {
            action = 'Bypassed · rework';
            verdict = 'fail';
        }
        if (index === 6) {
            unit = batchCode(currentBatch) + ` · ${count}/4`;
            if (failed(id)) action = 'Waiting for box';
            if (count === 4 && u > .681) action = 'Secure load';
            if (transit && trip.age < .25) action = 'Pallet departing';
            if (state.tour && state.tourSlot < c && count < 4 && !transit) action = 'Complete pallet';
        }
        if (state.tour && state.tourSlot === id + 1 && index <= 6) {
            action = 'Incoming unit';
            unit = jobId(state.tourSlot);
            verdict = 'pending';
        }
    } else {
        const here = trip.batch >= 0 && (trip.store ? 7 : 8) === index;
        if (here && trip.age < 2.701) {
            unit = batchCode(trip.batch);
            progress = clamp(trip.age / DROP);
            if (trip.age > DROP) action = trip.store ? 'Pallet stored' : 'Pallet shipped';
            else if (trip.age > 1.172) action = 'Hand-off';
            else action = trip.store ? 'Approaching bay' : 'Opening dock';
        } else {
            const delivered = index === 7 ? state.stored : state.shipped;
            unit = pad(delivered) + (delivered === 1 ? ' pallet' : ' pallets');
            action = 'Ready';
            progress = 0;
        }
    }
    byId('station').dataset.verdict = verdict;
    writeText('stageAction', action);
    writeText('stageUnit', unit);
    byId('stageProgress').style.transform = `scaleX(${progress.toFixed(4)})`;
}
function togglePause() {
    state.playing = !state.playing;
    byId('playIcon').setAttribute('href', state.playing ? '#i-pause' : '#i-play');
    byId('play').setAttribute('aria-label', state.playing ? 'Pause' : 'Resume');
    writeText('appState', state.playing ? 'RUNNING' : 'PAUSED');
    byId('appState').classList.toggle('idle', !state.playing);
}
function reset() {
    state.seconds = 0;
    state.time = INITIAL;
    state.stored = state.shipped = state.arrived = 0;
    state.routes = [];
    state.departures = [];
    state.lastRelease = 2;
    state.failed.clear();
    state.checked = 4;
    nextDecision('auto');
    state.tour = false;
    updateDispatch();
    refreshViewUI();
    markShadow();
    telemetry();
    toast('Production reset', 1380);
}
function selectPart(mesh) {
    if (state.selected) state.selected.material = cadMat;
    if (mesh && mesh === state.selected) mesh = null;
    state.selected = mesh;
    if (mesh) {
        mesh.material = highlight;
        byId('partCaption').innerHTML = `<b>${mesh.name}</b> · ${pad(detailedParts.indexOf(mesh) + 1)} / ${detailedParts.length}`;
    } else {
        writeText('partCaption', 'Select a part to highlight it');
    }
}
function detailMode(toggle) {
    if (toggle === state.product) return;
    state.product = toggle;
    cameraMove = null;
    if (toggle) {
        state.savedView = {position:camera.position.clone(), target:controls.target.clone(), top:state.top};
        state.top = false;
        prepareShowroom();
        controls.minDistance = .11;
        controls.maxDistance = 9;
        controls.maxPolarAngle = PI - .048;
    } else {
        controls.minDistance = .52;
        controls.maxDistance = 140;
        controls.maxPolarAngle = HALF - .037;
        controls.autoRotate = false;
        state.top = state.savedView.top;
    }
    clearTimeout(toastTimer);
    byId('toast').classList.remove('shown');
    document.body.classList.toggle('model', toggle);
    resize(false);
    refreshViewUI();
    cameraTo(toggle ? desiredView() : state.savedView, 0);
    canvas.setAttribute('aria-label', toggle ? 'Interactive JM35 model' : 'Interactive drone factory');
    markShadow();
}
function showOverview() {
    if (state.product) detailMode(false);
    chooseView(0);
}
function togglePlan() {
    state.top = !state.top;
    if (state.tour && !state.product) state.tour = false;
    refreshViewUI();
    cameraTo(desiredView(), .62);
}
function recenter() {
    state.top = false;
    refreshViewUI();
    cameraTo(desiredView(), .611);
}
function toggleSigns() {
    state.signs = !state.signs;
    refreshViewUI();
}
async function fullScreen() {
    try {
        if (document.fullscreenElement) {
            await document.exitFullscreen();
        } else {
            await document.documentElement.requestFullscreen();
        }
    } catch (err) {
        toast('Press F11 for fullscreen');
    }
}
function hitTest(event) {
    const rect = canvas.getBoundingClientRect();
    pointOnCanvas.set(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height);
    raycaster.setFromCamera(pointOnCanvas, camera);
    if (state.product) return raycaster.intersectObjects(detailedParts, false)[0];
    const hit = raycaster.intersectObjects(factory.children, true).find(item => {
        let node = item.object;
        while (node) {
            if (!node.visible) return false;
            node = node.parent;
        }
        return !item.object.material?.transparent;
    });
    return hit;
}
function bindEvents() {
    const actions = {
        home:showOverview, closeStation:showOverview, showHelp:() => byId('help').showModal(),
        closeHelp:() => byId('help').close(), fullScreen, play:togglePause, reset, toggleTour,
        product:() => detailMode(true), return:() => detailMode(false),
        recenter, plan:togglePlan, signs:toggleSigns
    };
    for (const [id, action] of Object.entries(actions)) byId(id).onclick = action;
    byId('help').addEventListener('click', e => {
        if (e.target === byId('help')) byId('help').close();
    });
    byId('explode').oninput = event => {
        const before = state.spread;
        state.spread = Number(event.target.value) / 100;
        byId('explodeValue').value = event.target.value + ' %';
        const delta = (state.spread - before) * .052;
        controls.target.y += delta;
        camera.position.y += delta;
        const scale = (1 + .364 * state.spread) / (1 + .364 * before);
        camera.position.sub(controls.target).multiplyScalar(scale).add(controls.target);
        markShadow();
    };
    byId('automove').onclick = () => {
        state.rotate = !state.rotate;
        setButton(byId('automove'), state.rotate);
    };
    byId('spin').onclick = () => {
        state.spin = !state.spin;
        setButton(byId('spin'), state.spin);
        if (!state.spin) state.rotorAngle = 0;
        markShadow();
    };
    for (const button of document.querySelectorAll('[data-speed]')) {
        button.onclick = () => {
            state.rate = Number(button.dataset.speed);
            for (const b of document.querySelectorAll('[data-speed]')) setButton(b, button === b);
        };
    }
    for (const button of document.querySelectorAll('[data-mode]')) {
        button.onclick = () => {
            state.mode = button.dataset.mode;
            for (const b of document.querySelectorAll('[data-mode]')) setButton(b, button === b);
            const next = routeFor(state.routes.length) === 'store' ? 'Storage' : 'Shipping';
            toast((state.mode === 'auto' ? 'Alternating · ' : '') + 'Next pallet → ' + next);
        };
    }
    for (const button of document.querySelectorAll('[data-cut]')) {
        button.onclick = () => {
            state.cut = button.dataset.cut;
            for (const b of document.querySelectorAll('[data-cut]')) setButton(b, button === b);
            refreshViewUI();
            markShadow();
        };
    }
    for (const button of document.querySelectorAll('[data-qc]')) {
        button.onclick = () => {
            nextDecision(button.dataset.qc);
            const message = {pass:'Pass', fail:'Fail → rework', auto:'Automatic inspection'};
            toast(jobId(state.checked + 1) + ' · ' + message[state.qcNext], 1400);
        };
    }
    let downAt = null;
    canvas.addEventListener('pointerdown', e => {
        downAt = [e.clientX, e.clientY];
    });
    canvas.addEventListener('pointerup', e => {
        if (!downAt || e.button !== 0 || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4) return;
        if (state.product) selectPart(hitTest(e)?.object || null);
        downAt = null;
    });
    canvas.addEventListener('dblclick', e => {
        const surface = hitTest(e);
        if (!surface?.point) return;
        if (!state.product) {
            state.tour = false;
            refreshViewUI();
        }
        const focus = surface.point;
        const offset = camera.position.clone().sub(controls.target);
        offset.setLength(clamp(offset.length() * .643, state.product ? .22 : 1.01, state.product ? 1.20 : 9));
        cameraTo({target:focus, position:focus.clone().add(offset)}, .547);
    });
    controls.addEventListener('start', () => {
        cameraMove = null;
        if (state.top) {
            state.top = false;
            setButton(byId('plan'), false);
        }
        if (state.product && state.rotate) {
            state.rotate = false;
            setButton(byId('automove'), false);
        }
    });
    document.addEventListener('keydown', e => {
        if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || byId('help').open) return;
        const key = e.key.toLowerCase();
        if (key === 'd') detailMode(!state.product);
        else if (key === 'escape') {
            if (state.product) detailMode(false);
            else showOverview();
        } else if (key === 'f') fullScreen();
        else if (key === 'r') recenter();
        else if (key === 't') togglePlan();
        else if (key === '?') byId('help').showModal();
        else if (state.product) return;
        else if (key >= '0' && key <= '8' && key.length === 1) chooseView(Number(key));
        else if (key === 'k') toggleTour();
        else if (key === 'b') toggleSigns();
        else if (e.code === 'Space') {
            e.preventDefault();
            togglePause();
        }
    });
    window.addEventListener('resize', () => resize());
    document.addEventListener('visibilitychange', () => { lastFrameMs = 0; });
    canvas.addEventListener('webglcontextlost', e => {
        e.preventDefault();
        showFailure('Graphics interrupted. Restoring the view …');
    });
    canvas.addEventListener('webglcontextrestored', () => {
        markShadow();
        byId('loading').classList.add('gone');
    });
}
function draw(now) {
    const delta = lastFrameMs ? clamp((now - lastFrameMs) / 1000, 0, .17) : 0;
    lastFrameMs = now;
    const running = state.playing && !byId('help').open && !state.product && !document.hidden;
    if (running) {
        state.seconds += delta * state.rate;
        state.time = INITIAL + state.seconds / CYCLE;
        updateDispatch();
        tourCamera();
    }
    if (state.product) {
        animateDetail(delta);
    } else {
        for (const animate of animations) animate(mod(state.time), state.time);
        telemetry();
    }
    moveCamera(delta);
    refreshMarkers();
    if ((running || (state.product && state.spin)) && now - lastShadow > 48) {
        lastShadow = now;
        markShadow();
    }
    renderer.render(state.product ? showroom : factory, camera);
    requestAnimationFrame(draw);
}
function start() {
    buildHall();
    buildBackline();
    buildConveyor();
    buildPartsCell();
    buildElectronics();
    buildAssembly();
    buildInspection();
    buildPacking();
    buildWarehouse();
    buildPalletizing();
    buildFeederTraffic();
    buildNavigation();
    bindEvents();
    resize();
    refreshViewUI();
    draw(performance.now());
    requestAnimationFrame(() => byId('loading').classList.add('gone'));
}
// Labels in the scene are drawn once, so load their face first (DESIGN.md §4).
Promise.allSettled([document.fonts.load('700 74px "Iosevka Charon"')])
    .then(() => document.fonts.ready).then(start).catch(err => {
    console.error(err);
    showFailure('Unable to build the factory: ' + err.message);
});
})();
