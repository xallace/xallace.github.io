/* GPS Fundamentals · 3D Drone Inspection Lab — Interactive 3D Engine & Precision Instrument UI */
'use strict';

(() => {
  const {
    f1, line, path, text, symbolSvg, frame,
    GROUPS, TYPES, typeById, DATUM_TEXT, PRINCIPLES, checkFrame,
    FIG, inspectJM35, jm35Reading, envelopeTopics, droneRoute,
    PRESETS, PAIRED, isPair, comparisonText, evaluateEnvelope
  } = window.GPSModel;

function createJM35(container, loadExample) {
  const station = {
    "gerad": {
      "part": "Crossbar",
      "feature": "Camera cage · upper crossbar",
      "question": "Is this one line straight?",
      "description": "The orange trace follows one generator of the Ø5.20 mm outside surface, not its centre axis. The straight land is 23.50 mm long.",
      "method": "Extract a longitudinal line in the indicated section. The enclosing pair of straight lines can move and rotate. No datum is involved.",
      "caution": "An individual straight line does not establish the form of the entire cylinder."
    },
    "eben": {
      "part": "Arm",
      "feature": "Front-right arm · upper face",
      "question": "Could the motor rock on the arm?",
      "description": "The blue outlines span the upper face of the 4.00 mm arm. Orange samples illustrate a warped face. The holes contain no material to inspect.",
      "method": "Evaluate the surface between two freely oriented parallel planes. If only the motor seat matters, define that restricted area explicitly.",
      "caution": "A flat upper face can still be inclined to the underside. Compare parallelism on the upper deck."
    },
    "rund": {
      "part": "Crossbar",
      "feature": "Camera cage · upper crossbar",
      "question": "Can a two-point check miss a lobed section?",
      "description": "One circular trace is marked on the Ø5.20 mm land. Roundness applies to the relevant circular sections, assessed individually.",
      "method": "Fit two concentric circles to each extracted roundness profile. The centre may change between sections; it is not a datum axis.",
      "caution": "A tapered surface can have perfectly round sections and still fail cylindricity."
    },
    "zyl": {
      "part": "Crossbar",
      "feature": "Camera cage · upper crossbar",
      "question": "Are individually round sections enough?",
      "description": "The orange sections sample one continuous cylindrical land. The two end chamfers are different features.",
      "method": "Evaluate all the extracted surface points together between one pair of coaxial cylinders, free to translate and rotate.",
      "caution": "Taper, barrel shape or a bowed centreline can consume the zone even when individual sections look round."
    },
    "linie": {
      "part": "Blade",
      "feature": "Front-left propeller · section 05",
      "question": "Does this section match its intended curve?",
      "description": "The orange trace simulates a deviation from the fifth of eight FreeCAD loft sections. Its sketch plane is 31.00 mm from the hub axis along the local blade direction.",
      "method": "Define the section and nominal curve, then compare the extracted line with the two offset boundaries. State any required datum constraints.",
      "caution": "A correct section does not guarantee the blade surface between sections. This blade is a reconstructed contour, not a factory airfoil."
    },
    "flaeche": {
      "part": "Blade",
      "feature": "Front-left propeller · swept blade",
      "question": "Could the twist be wrong between sections?",
      "description": "The orange ribs mark the loft stations visible outside the hub. The proposed requirement covers the continuous blade skin, not just those traces.",
      "method": "Define the controlled surface and reference geometry. Compare a 3D scan with the surface zone under the specified alignment; a datum system can also control orientation or location.",
      "caution": "Do not freely best-fit away an orientation error when the blade is meant to be located to the hub. This is not an aerodynamic qualification."
    },
    "para": {
      "part": "Deck",
      "feature": "Slotted upper deck · opposing faces",
      "question": "Can a flat deck still be a wedge?",
      "description": "Use the underside of the 2.00 mm deck as a candidate datum feature. Orange samples illustrate a slope on the upper face; the white dashed outline indicates the underside.",
      "method": "Establish the datum plane from the lower face. The upper surface must fit between two planes parallel to that datum. The zone can shift in height.",
      "caution": "The distance between the faces still needs its own size specification. Flatness by itself would not control this wedge."
    },
    "recht": {
      "part": "Bore",
      "feature": "Front-right arm · selected bore",
      "question": "Is the hole square to the motor seat?",
      "description": "Face A is the top motor seat. The orange line represents a simulated median line of one Ø2.20 mm hole through the full 4.00 mm thickness.",
      "method": "Assess the extracted median line in a cylindrical zone normal to A. The zone may move sideways.",
      "caution": "A sideways shift alone does not change perpendicularity. Try Offset, then Tilt, and compare the same hole under position control."
    },
    "neig": {
      "part": "Keel",
      "feature": "Lower keel · rear corner",
      "question": "Which angle is part geometry rather than a setting?",
      "description": "The nominal corner face is at 45° to the highlighted rear face A. The camera’s 15° installed tilt is a different kind of information.",
      "method": "With the rear face as the example datum, specify the intended exact 45° angle. The inclined face must fit between two planes at that orientation.",
      "caution": "The tolerance controls a distance in mm, not an angular plus/minus limit. The schematic drawing shows a different nominal angle of 30°."
    },
    "pos": {
      "part": "Bore",
      "feature": "Front-right arm · 9 × 9 mm pattern",
      "question": "Is the right-size hole in the right place?",
      "description": "The orange axis represents one of four Ø2.20 mm holes through a 4.00 mm arm. Its nominal centre is X = +4.50 mm, Y = −4.50 mm relative to bore B.",
      "method": "For one illustrative A | B | C setup, compare its extracted median line with the fixed Ø0.10 mm cylinder at the theoretically exact location. A radial shift of 0.060 mm requires a zone diameter of 0.120 mm.",
      "caution": "Local gap uses the simplified Ø1.80 mm screw shank at nominal position with parallel axes. One hole does not establish pattern compliance or assembly fit."
    },
    "koax": {
      "part": "Crossbar",
      "feature": "Camera cage · upper crossbar",
      "question": "Do the bore and the outside share an axis?",
      "description": "Orange shows the simulated median line of the Ø2.20 mm through-bore. The blue Ø5.20 mm outside cylinder on this same part supplies an illustrative datum axis.",
      "method": "Establish the datum from the outer land. Assess the extracted median line of the bore against a cylinder centred on that datum axis.",
      "caution": "This is the coaxiality case. Assessing only the centre of one section would not cover the length of the bore."
    },
    "sym": {
      "part": "Carrier",
      "feature": "GNSS carrier · board pocket",
      "question": "Is the pocket centred between the outer walls?",
      "description": "The two inner faces are 18.40 mm apart. Their simulated median surface is orange. The opposed outer faces in blue are 21.60 mm apart. Both pairs are centred in the nominal CAD.",
      "method": "Use the outer width to establish a datum median plane. Check whether the extracted median surface of the pocket stays between planes symmetric about it.",
      "caution": "An on-size pocket can be off-centre. On this flexible TPU carrier the condition of restraint would matter."
    },
    "lauf": {
      "part": "One ring",
      "feature": "P1604 bell · radial trace",
      "question": "What would a fixed probe see in one revolution?",
      "description": "The orange ring is one trace on the Ø20.10 mm outer land. The dashed circle represents the Ø17.20 mm inner surface used to establish datum axis A for this example.",
      "method": "Rotate about the datum axis. At a given axial station, compare the highest and lowest radial readings. Repeat for the applicable sections, evaluating each separately.",
      "caution": "The generic drawing shows a common A-B axis. Here one internal cylindrical surface supplies axis A. Neither establishes actual bearing alignment."
    },
    "gesamt": {
      "part": "Full land",
      "feature": "P1604 bell · full outer land",
      "question": "What does a single circular trace miss?",
      "description": "The probe traverses the 5.52 mm outer land. Blue boundaries show the limit cylinders. The chart envelope represents all heights, not only the live path.",
      "method": "Compare the highest and lowest radial readings across the whole land while rotating and traversing axially. Keep one common reference and do not re-zero each section.",
      "caution": "A concentric taper may show no variation within any one circular trace but still produce total radial run-out."
    }
  };
  const cases8015 = [
    {
      "question": "What changes when one GPS requirement is introduced?",
      "answer": "The applied specification brings its applicable GPS rules with it. It does not automatically assign limits to every other nominal CAD surface.",
      "tip": "Identify the released drawing or digital product definition before deciding what to inspect.",
      "type": "pos"
    },
    {
      "question": "Which rules describe this bore?",
      "answer": "Distinguish fundamental principles from the rules for geometrical indications, datum establishment and pattern specifications. They answer different questions.",
      "tip": "For this lesson, distinguish the roles of ISO 8015, ISO 1101, ISO 5459 and, if treating the holes as a pattern, ISO 5458.",
      "type": "pos"
    },
    {
      "question": "Is the loft a production requirement?",
      "answer": "The propeller shape was estimated from reference photos. A detailed CAD surface is not by itself evidence of a released manufacturer specification.",
      "tip": "Find the controlled product definition. Never convert a plausible reconstruction into an acceptance limit by assumption.",
      "type": "linie"
    },
    {
      "question": "The whole face or only the motor seat?",
      "answer": "A callout on the continuous arm face and one restricted to a stated seat area do not necessarily control the same region.",
      "tip": "Before selecting measurement points, mark the intended feature boundaries and any restricted area.",
      "type": "eben"
    },
    {
      "question": "Can the screw fit while the hole fails position?",
      "answer": "Try Offset: the Ø2.20 bore can clear the screw yet fail position. Its axis is still normal to the motor seat.",
      "tip": "Compare the position, perpendicularity and local gap readings separately. Functional fit is different from conformance.",
      "type": "pos"
    },
    {
      "question": "Does writing 9.00 make the pitch tighter than 9?",
      "answer": "Both notations represent the same numerical value. Trailing zeros alone do not establish a tolerance or manufacturing accuracy.",
      "tip": "Find the actual size, location and general specifications. The nominal value alone is not an acceptance interval.",
      "type": "pos"
    },
    {
      "question": "What does a diameter check actually evaluate?",
      "answer": "For a size specification, establish the applicable default operator and any explicit modifiers. A local two-point result and a perfect-form envelope check can disagree.",
      "tip": "Use the envelope calculator to compare both operators. Do not transfer the shaft’s Ø20 limits to this Ø5.20 crossbar.",
      "type": "rund"
    },
    {
      "question": "Could temperature change the board pocket reading?",
      "answer": "The nominal pocket width is 18.40 mm. Identify the dimensional reference temperature and any specified conditioning before comparing observations on polymer parts.",
      "tip": "Record the relevant conditions. Do not invent thermal or humidity compensation from the CAD model.",
      "type": "sym"
    },
    {
      "question": "What happens when the TPU tray is clamped?",
      "answer": "A compliant pocket can change shape under restraint. An unspecified clamp load would make the comparison hard to reproduce.",
      "tip": "State the evaluation condition and any required restraint. Do not assume a pressed-flat reading represents the free part.",
      "type": "sym"
    },
    {
      "question": "Do ten traces prove the whole bell is acceptable?",
      "answer": "A single trace can miss taper on the bell. Compare one ring with the whole land.",
      "tip": "Ask what a sparse sampling plan could miss before treating its result as a full-surface assessment.",
      "type": "gesamt"
    },
    {
      "question": "Which requirement addresses the mounting problem?",
      "answer": "Hole size, axis direction and location can affect the joint in different ways. A clearance calculation using a simplified shank is not a complete fit analysis.",
      "tip": "Start from the mating geometry, assembly sequence and allowed motion. Then justify the datum features and limits.",
      "type": "recht"
    },
    {
      "question": "What applies to an unmarked deck face?",
      "answer": "Check the relevant general specification, its scope and the interaction with any individual indication on this feature. Do not infer a limit from CAD precision.",
      "tip": "Find the complete drawing notes or digital specification before deciding whether a general requirement applies.",
      "type": "para"
    },
    {
      "question": "Can a boundary value be accepted automatically?",
      "answer": "An ideal calculation can put an axis exactly at a boundary. A physical result also needs the applicable decision rule and measurement uncertainty.",
      "tip": "Separate the designer’s responsibility for the definition from the evidence needed to demonstrate conformance. This study contains no measured data.",
      "type": "pos"
    }
  ];
  const $ = selector => container.querySelector(selector);
  const $$ = selector => [...container.querySelectorAll(selector)];
  const blue = '#61c5ff', red = '#ff846a', green = '#7fe7b6', ink = '#edf4ff';
  const degree = Math.PI / 180, TAU = 2 * Math.PI;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = t => t * t * (3 - 2 * t);
  const n = x => (Math.abs(x) < 0.0000001 ? 0 : x).toFixed(3);
  const add = (a, b) => a.map((x, i) => x + b[i]);
  const sub = (a, b) => a.map((x, i) => x - b[i]);
  const mul = (a, k) => a.map(x => x * k);
  const lerp = (a, b, k) => a.map((x, i) => mix(x, b[i], k));
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const range = count => Array.from({length:count}, (_, i) => i);
  const turns = (count, fn) => range(count + 1).map(i => fn(i / count * TAU, i / count));
  const vec = (m, p) => [0,1,2].map(i => m[i]*p[0] + m[i+3]*p[1] + m[i+6]*p[2]);
  const spinMatrix = (basis, a) => {
    const c = Math.cos(a), s = Math.sin(a);
    const m = basis.slice();
    for (let i=0; i<9; i+=3) {
      m[i] = c*basis[i] - s*basis[i+1];
      m[i+1] = s*basis[i] + c*basis[i+1];
    }
    return m;
  };
  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let reduceMotion = motionQuery.matches;

  // The assembly and all inspection overlays share this orthographic frame.
  function viewAxes(cam, width, height) {
    const az = cam.az * degree, el = cam.el * degree;
    const c = Math.cos(az), s = Math.sin(az), ca = Math.cos(el), sa = Math.sin(el);
    const roll = (cam.roll || 0) * degree;
    const across = [c, s, 0], vertical = [-s*sa, c*sa, ca], eye = [s*ca, -c*ca, sa];
    const right = add(mul(across, Math.cos(roll)), mul(vertical, Math.sin(roll)));
    const up = sub(mul(vertical, Math.cos(roll)), mul(across, Math.sin(roll)));
    const pixels = Math.min(width/cam.w, height/cam.h) / cam.zoom;
    const rotate = p => [dot(p,right), dot(p,up), dot(p,eye)];
    const mapPoint = p => rotate(sub(p,cam.at));
    function project(p) {
      const v = mapPoint(p);
      return [width/2 + v[0]*pixels, height/2 - v[1]*pixels, v[2]];
    }
    return {width, height, pixels, rotate, mapPoint, project, right, up, eye};
  }

  function decode16(base64) {
    const raw = atob(base64);
    const array = new Uint8Array(raw.length);
    for (let i=0; i<raw.length; i++) array[i] = raw.charCodeAt(i);
    return new Uint16Array(array.buffer);
  }

  function prepare(part) {
    const quantized = decode16(part.vertices);
    const indices = decode16(part.triangles);
    const vertex = new Float32Array(quantized.length);
    const normal = new Float32Array(vertex.length);
    const sum = new Float32Array(vertex.length);
    for (let i=0; i<vertex.length; i++) {
      vertex[i] = part.lo[i%3] + quantized[i] * (part.size[i%3]/65535);
    }
    const planes = new Float32Array(indices.length);
    for (let i=0; i<indices.length; i+=3) {
      const a=indices[i]*3, b=indices[i+1]*3, c=indices[i+2]*3;
      const ux=vertex[b]-vertex[a], uy=vertex[b+1]-vertex[a+1], uz=vertex[b+2]-vertex[a+2];
      const vx=vertex[c]-vertex[a], vy=vertex[c+1]-vertex[a+1], vz=vertex[c+2]-vertex[a+2];
      const nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
      const inv = 1 / (Math.hypot(nx,ny,nz) || 1);
      planes[i]=nx*inv;
      planes[i+1]=ny*inv;
      planes[i+2]=nz*inv;
      for (let j=0; j<3; j++) {
        const offset = indices[i+j]*3;
        sum[offset]+=planes[i];
        sum[offset+1]+=planes[i+1];
        sum[offset+2]+=planes[i+2];
      }
    }
    for (let i=0; i<sum.length; i+=3) {
      const inv=1/(Math.hypot(sum[i],sum[i+1],sum[i+2]) || 1);
      for (let j=0; j<3; j++) normal[i+j]=sum[i+j]*inv;
    }
    const interleaved = new Float32Array(indices.length*6);
    for (let i=0; i<indices.length; i++) {
      const a = indices[i]*3, f = i-i%3;
      const smooth = normal[a]*planes[f] + normal[a+1]*planes[f+1] + normal[a+2]*planes[f+2] > .944;
      for (let j=0; j<3; j++) {
        interleaved[6*i+j]=vertex[a+j];
        interleaved[6*i+3+j]=smooth ? normal[a+j] : planes[f+j];
      }
    }
    const colour = part.rgb.map(v => v/255);
    const metal = part.rgb[0] >= 125 && Math.abs(part.rgb[0]-part.rgb[2]) < 40;
    return {
      name:part.name, colour, metal, vertex, indices, interleaved,
      centre:add(part.lo,mul(part.size,.5)), radius:Math.hypot(...part.size)/2
    };
  }

  // Opaque first, then nearest translucent surface only. The depth pre-pass prevents
  // several hundred overlapping glass faces from hiding a selected internal feature.
  function makeGPU(canvas, parts) {
    const gl = canvas.getContext('webgl', {alpha:true,antialias:true,premultipliedAlpha:true});
    if (!gl) return null;
    function shader(kind, source) {
      const result = gl.createShader(kind);
      gl.shaderSource(result, source);
      gl.compileShader(result);
      if (!gl.getShaderParameter(result,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(result));
      return result;
    }
    const program=gl.createProgram();
    gl.attachShader(program,shader(gl.VERTEX_SHADER, `
      attribute vec3 position, normal;
      uniform mat3 rotation;
      uniform vec3 translation, zoom;
      varying vec3 N;
      void main(){
        vec3 p = rotation * position + translation;
        gl_Position = vec4(p * zoom, 1.);
        N = rotation * normal;
      }`));
    gl.attachShader(program,shader(gl.FRAGMENT_SHADER, `
      precision mediump float;
      varying vec3 N;
      uniform vec4 paint;
      uniform float metal;
      void main(){
        vec3 n = normalize(N);
        if (!gl_FrontFacing) n = -n;
        vec3 sun = normalize(vec3(-.42,.73,.66));
        vec3 fill = normalize(vec3(.75,.2,.38));
        float lit = .46 + .52*max(0.,dot(n,sun)) + .20*max(0.,dot(n,fill));
        float edge = pow(clamp(1.-n.z,0.,1.),3.);
        float spec = pow(max(0.,dot(n,normalize(sun+vec3(0.,0.,1.)))),30.);
        vec3 rgb = paint.rgb*lit + vec3(.044,.061,.083) + edge*vec3(.11,.16,.21) + spec*(.09+.40*metal);
        rgb = mix(vec3(.23,.38,.53)*lit + .12, rgb, smoothstep(.10,.80,paint.a));
        gl_FragColor = vec4(rgb*paint.a,paint.a);
      }`));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const pos = gl.getAttribLocation(program,'position'), norm = gl.getAttribLocation(program,'normal');
    const uniform = name => gl.getUniformLocation(program,name);
    const rot=uniform('rotation'), offset=uniform('translation'), zoom=uniform('zoom');
    const paint=uniform('paint'), metal=uniform('metal');
    for (const mesh of parts) {
      mesh.buffer=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.interleaved, gl.STATIC_DRAW);
    }
    gl.enableVertexAttribArray(pos);
    gl.enableVertexAttribArray(norm);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0,0,0,0);
    function draw(job) {
      const part = job.part;
      gl.bindBuffer(gl.ARRAY_BUFFER, part.buffer);
      gl.vertexAttribPointer(pos,3,gl.FLOAT,false,24,0);
      gl.vertexAttribPointer(norm,3,gl.FLOAT,false,24,12);
      gl.uniformMatrix3fv(rot,false,job.rot);
      gl.uniform3fv(offset,job.offset);
      gl.uniform4f(paint,...job.tint,job.alpha);
      gl.uniform1f(metal,part.metal ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES,0,part.indices.length);
    }
    return (camera, jobs) => {
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.BLEND);
      gl.uniform3f(zoom,2*camera.pixels/camera.width,2*camera.pixels/camera.height,-1/1400);
      const transparent = [];
      for (const job of jobs) {
        if (job.alpha >= .999) draw(job);
        else transparent.push(job);
      }
      // Blend the inspected part first, then the nearest surrounding surface.
      // Otherwise an almost invisible screw can hide the feature during a flight.
      for (const group of [true, false]) {
        const layer = transparent.filter(job => job.priority === group);
        if (!layer.length) continue;
        gl.colorMask(false, false, false, false);
        layer.forEach(draw);
        gl.colorMask(true, true, true, true);
        gl.enable(gl.BLEND);
        layer.forEach(draw);
      }
    };
  }

  // Software depth buffer for browsers without WebGL. The same triangle test is used
  // at a single pixel to pick the visible part without needing a second GPU canvas.
  function softwareView(canvas) {
    const context=canvas.getContext('2d');
    let pixels=null, zBuffer=null;
    return (camera, jobs) => {
      const w=canvas.width, h=canvas.height;
      if (!pixels || pixels.width!==w || pixels.height!==h) {
        pixels=context.createImageData(w,h);
        zBuffer=new Float32Array(w*h);
      }
      pixels.data.fill(0);
      zBuffer.fill(-Infinity);
      const solid=jobs.filter(item=>item.alpha>.998);
      const glass=jobs.filter(item=>item.alpha<=.998);
      for (const job of solid) rasterize(job, camera, w, h, zBuffer, pixels.data);
      for (const group of [true, false]) {
        const layer = glass.filter(job => job.priority === group);
        if (!layer.length) continue;
        const base = pixels.data.slice();
        for (const job of layer) rasterize(job, camera, w, h, zBuffer, pixels.data, base);
      }
      context.putImageData(pixels,0,0);
    };
  }

  function rasterize(job, camera, w, h, depth, image, below=null, point=null) {
    const {part,rot:m,offset:d,tint,alpha} = job;
    const coords=part.vertex;
    const faces=part.indices;
    const projected = part.transformed ??= new Float32Array(coords.length);
    const scale=camera.pixels*(point ? 1 : w/camera.width);
    const cx=point ? camera.width/2-point[0] : w/2;
    const cy=point ? camera.height/2-point[1] : h/2;
    for (let i=0;i<coords.length;i+=3) {
      const x=coords[i],y=coords[i+1],z=coords[i+2];
      projected[i]=cx+scale*(m[0]*x+m[3]*y+m[6]*z+d[0]);
      projected[i+1]=cy-scale*(m[1]*x+m[4]*y+m[7]*z+d[1]);
      projected[i+2]=m[2]*x+m[5]*y+m[8]*z+d[2];
    }
    for (let i=0;i<faces.length;i+=3) {
      const a=faces[i]*3,b=faces[i+1]*3,c=faces[i+2]*3;
      const ax=projected[a],ay=projected[a+1],az=projected[a+2];
      const bx=projected[b],by=projected[b+1],bz=projected[b+2];
      const dx=projected[c],dy=projected[c+1],dz=projected[c+2];
      const ux=bx-ax,uy=by-ay,vx=dx-ax,vy=dy-ay;
      const determinant=ux*vy-uy*vx;
      if (determinant>=-1e-9) continue;
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx,dx)));
      const x1=Math.min(w-1,Math.floor(Math.max(ax,bx,dx)));
      const y0=Math.max(0,Math.ceil(Math.min(ay,by,dy)));
      const y1=Math.min(h-1,Math.floor(Math.max(ay,by,dy)));
      if (x0>x1 || y0>y1) continue;
      const nx=((bz-az)*vy-uy*(dz-az))*scale;
      const ny=(ux*(dz-az)-(bz-az)*vx)*scale;
      const length=Math.hypot(nx,ny,determinant);
      const light=.54+.55*Math.max(0,(-.41*nx+.69*ny-.61*determinant)/length);
      for (let y=y0;y<=y1;y++) for (let x=x0;x<=x1;x++) {
        const u=((x-ax)*vy-(y-ay)*vx)/determinant;
        const v=((y-ay)*ux-(x-ax)*uy)/determinant;
        if (u<0 || v<0 || u+v>1) continue;
        const z=az+u*(bz-az)+v*(dz-az);
        const index=y*w+x;
        if (z<=depth[index]) continue;
        depth[index]=z;
        if (point) continue;
        const pixel=index*4;
        const base=below ? (1-alpha)*below[pixel+3]/255 : 0;
        for (let k=0;k<3;k++) {
          const col=light*tint[k]*255+12+k*4;
          image[pixel+k]=below ? (alpha*col+base*below[pixel+k])/(alpha+base) : col;
        }
        image[pixel+3]=(alpha+base)*255;
      }
    }
  }

  // Camera targets are part-local. The same placements move the model, its
  // annotations, the projected picking geometry and its inspection examples.
  const order = ['pos','recht','eben','para','neig','gerad','rund','zyl','koax','sym','linie','flaeche','lauf','gesamt'];
  const views = {
    // occurrence, point of interest, bearing, elevation, minimum width and height
    home:['', [0,3,17.3],23,38,269,163],
    datum:['ArmFR',[-25.4,0,2],-31,57,106,51],
    eben:['ArmFR',[-25.4,0,2],-19,33,101,48],
    para:['DeckInstalled',[0,8,1],71,28,137,83],
    neig:['KeelInstalled',[6.8,59,1],156,38,35,20],
    gerad:['NoseBarUpper',[0,0,0],25,24,34,17],
    rund:['NoseBarUpper',[0,0,0],47,25,30,17],
    zyl:['NoseBarUpper',[0,0,0],35,21,32,17],
    koax:['NoseBarUpper',[0,0,0],59,17,29,17],
    sym:['GPSCradleInstalled',[0,-3,1],-157,55,46,38],
    linie:['PropFL',[28,-2,2],40,34,50,27],
    flaeche:['PropFL',[21,-1,2],13,48,61,34],
    pos:['ArmFR',[1,-1,2],-17,46,32,24],
    recht:['ArmFR',[1,-1,2],-17,46,32,24],
    lauf:['BellFR',[3.3,0,7.4],19,21,42,29],
    gesamt:['BellFR',[3.3,0,7.4],19,21,42,29]
  };
  const preset = PRESETS;
  const exampleErrors = {
    gerad: .032, eben: .062, rund: .035, zyl: .072,
    linie: .080, flaeche: .180, para: .120, neig: .040, koax: .048, sym: .120
  };
  const more = {
    eben:'A symmetric saddle has a peak-to-valley span f. Blue planes are free to tilt as a pair.',
    para:'The lower face establishes A. The blue zone can move up or down, but cannot tilt to follow the wedge.',
    neig:'The two planes are oriented at the theoretically exact 45° to rear datum A. The tolerance is a distance, not degrees.',
    gerad:'A symmetric bow on a longitudinal generator. The two enclosing lines are free to translate and rotate.',
    rund:'A three-lobed section alternates between two concentric circles. Each section is evaluated separately.',
    zyl:'A taper is shown between two coaxial cylinders. Every section can be round while this land fails cylindricity.',
    koax:'The outside land establishes axis A. Twice the largest radial displacement gives the diameter needed by the median line.',
    sym:'The outside width establishes median plane A. Twice the pocket-centre shift is the zone width needed.',
    linie:'A section cut through the FreeCAD loft at 31 mm. Blue boundaries are normal offsets from that curve; f is twice the peak residual after alignment.',
    flaeche:'Several design sections illustrate a continuous surface zone. The orange traces are sample residuals after alignment, not a scan of this blade.',
    pos:'The fixed Ø0.10 zone allows 0.050 mm of radial offset through the full arm thickness.',
    recht:'The Ø0.02 zone stays normal to A but can slide sideways. Only the end-to-end lean counts here.',
    lauf:'Hold the probe at one height for a revolution. The range of readings is circular run-out.',
    gesamt:'Sweep the probe along the spinning bell. Compare all readings against one reference.'
  };
  const groupByPart = {
    RotorArm:'pos', MotorFastenerSet:'pos', P1604Stator:'pos', ArmShoe:'pos', P1604Bell:'lauf',
    Hurricane3520A:'linie', Hurricane3520B:'flaeche', PropFastenerPair:'linie', UpperDeck:'para',
    LowerKeel:'neig', ForeClamp:'eben', NoseCrossbar:'rund', CameraCheek:'gerad', CameraIsolation:'rund',
    O4Camera:'rund', FlywooOptics:'rund', GPSCradle:'sym', M10180:'sym', TailTPU:'neig'
  };
  const hotspots = [
    ['pos','Motor arm','ArmFR',[-29,0,4]],
    ['rund','Crossbar','NoseBarUpper',[10,-2.2,1.3]],
    ['para','Deck','DeckInstalled',[11,-2,2]],
    ['neig','Keel','KeelInstalled',[13,60,1]],
    ['linie','Blade','PropFL',[0,0,4]],
    ['sym','Carrier','GPSCradleInstalled',[-10.2,-5,2.5]],
    ['lauf','Motor bell','BellFR',[-8,4,6]]
  ];
  const stage=$('#jm-stage'), canvas=$('#jm-model'), glass=$('#jm-ink');
  const pen=glass.getContext('2d');
  let model, parts, links, renderer, gpu=false, loading=false, ready=false;
  let targetKey='home', lesson='home', focus='home', principle=-1;
  let camera, axis, poses={}, jobs=[], hitZones=[], flight=null;
  let request=0, lastTime=0, lastPaint=0, phase=0, flightSeconds=0, tour=false;
  let playing=!reduceMotion, zone=true, labels=true, exploded=true, context=.085, battery=false;
  let datumStep = 0;
  let simulation={e:.06,delta:0,ecc:.020,slope:.012,t:.10,f:.08};
  let cframe=null, hudAlpha=1, closeUp=false;
  const home=()=>focus==='home';
  const isBore=()=>lesson==='pos'||lesson==='recht';
  const rotary=()=>lesson==='lauf'||lesson==='gesamt';
  const transform=(pose,p)=>add(pose.loc,vec(pose.basis,p));
  // The overview has a continuous separation control. Inspection steps use a
  // targeted displacement so the features and the witness geometry stay together.
  let separation = 0;
  let previousSpread = .86;
  const splitOffsets = {
    KeelInstalled: [0, 0, -28], ForeClampInstalled: [0, -5, 8], DeckInstalled: [0, 0, 47],
    CheekLeft: [-24, -8, 13], CheekRight: [24, -8, 13],
    CameraMountInstalled: [0, -21, 7], CameraInstalled: [0, -38, 8],
    WideLensInstalled: [0, -53, 8], NoseBarUpper: [0, -14, 39], NoseBarLower: [0, -12, -10],
    GPSCradleInstalled: [0, -7, 66], GPSInstalled: [0, -7, 85],
    AIOInstalled: [0, 0, 12], StackSpacersInstalled: [0, 0, 18], AirUnitInstalled: [0, 0, 31],
    ELRSInstalled: [0, 4, 7], O4AntennaInstalled: [0, 31, 21], ELRSAntennaInstalled: [0, 30, 0],
    TailTPUInstalled: [0, 11, 5], PowerPigtailInstalled: [10, 16, 10],
    AvionicsLoomInstalled: [0, 0, -13], BatteryOptional: [0, 19, 117]
  };
  function splitVector(name) {
    if (splitOffsets[name]) return splitOffsets[name];
    if (/^(MidSpacer|TailSpacer)/.test(name)) return [0, 0, 18];
    const corner = name.match(/^(MotorBolts|Shoe|Wires|Arm|Stator|Bell|Prop|PropRetainers)(FL|FR|RL|RR)$/);
    if (!corner) return [0, 0, 0];
    const height = {
      MotorBolts: -35, Shoe: -15, Wires: -8, Arm: -1, Stator: 9,
      Bell: 26, Prop: 47, PropRetainers: 61
    }[corner[1]];
    return [corner[2][1] === 'L' ? -11 : 11, corner[2][0] === 'F' ? -9 : 9, height];
  }
  // Keep the assembly camera in model coordinates. Idle movement changes the
  // projection only; it is never baked into a placement or inspection geometry.
  let assemblyMemory = null;
  let idleTime = 0;
  let idleEnabled = true;
  let revealStart = null;
  let revealAmount = 1;
  const copyCamera = cam => ({...cam, at: [...cam.at]});
  function liveCamera() {
    if (!home() || !idleEnabled || reduceMotion || separation || flight) return camera;
    const wave = idleTime;
    return {
      ...camera,
      at: add(camera.at, [0, 0, -1.05 * Math.sin(wave * 1.22)]),
      el: camera.el + 1.36 * Math.sin(wave * .92),
      roll: 1.28 * Math.sin(wave * .77) + .28 * Math.sin(wave * 1.63)
    };
  }
  function rememberHome() {
    if (!camera) return;
    const base = flight ? flight.next : camera;
    assemblyMemory = {
      camera: copyCamera(base),
      separation, idleTime, idleEnabled, phase, playing
    };
    if (!flight) camera = copyCamera(liveCamera());
  }
  function restoreHome() {
    if (!assemblyMemory) return null;
    const memory = assemblyMemory;
    assemblyMemory = null;
    separation = memory.separation;
    idleEnabled = memory.idleEnabled;
    idleTime = memory.idleTime;
    phase = memory.phase;
    playing = memory.playing;
    return copyCamera(memory.camera);
  }
  function reveal(delay = 0) {
    revealStart = reduceMotion || home() || focus === 'datum' || !zone ? null : performance.now() + delay;
    revealAmount = revealStart === null ? 1 : 0;
    drawSoon();
  }
  function syncMotionButton() {
    const button = $('#jm-pause');
    button.dataset.playing = String(playing);
    button.title = playing ? 'Pause motion' : 'Play motion';
    button.setAttribute('aria-label', button.title);
  }
  function setMotionPreference(reduced) {
    reduceMotion = reduced;
    $('#jm-reduce').checked = reduced;
    container.classList.toggle('reduce-motion', reduced);
    if (reduced) {
      playing = false;
      if (assemblyMemory) assemblyMemory.playing = false;
      stopTour();
      revealStart = null;
      revealAmount = 1;
      if (flight) flyTo(focus, true, flight.next);
    }
    syncMotionButton();
    drawSoon();
  }
  function updateAssemblyControls() {
    const isSplit = separation > 0;
    const spread = $('#jm-spread');
    spread.value = Math.round(separation * 100);
    rangeFill(spread);
    $('#jm-spread-val').textContent = spread.value + '%';
    $('#jm-explode').checked = isSplit;
    $('#jm-part').textContent = 'JM3.5';
    $('#jm-note').textContent = isSplit ? 'Exploded view · illustrative spacing' : '160 mm quadcopter';
    $('.jm-view').classList.toggle('is-split', isSplit);
    $('.assembly-data').hidden = isSplit;
    spread.closest('label').hidden = !isSplit;
  }
  function changeSeparation(next, animate) {
    stopTour();
    if (next > 0) previousSpread = next;
    separation = next;
    updateAssemblyControls();
    if (animate || flight) {
      flyTo('home', !animate);
      return;
    }
    // Keep any user orbit and zoom while changing the spacing slider.
    const plan = planView('home');
    if (idleEnabled) camera.el = plan.el;
    for (const link of Object.values(links)) {
      poses[link.name].loc = add(link.loc, offsetOf(link.name, 'home'));
    }
    camera.w = plan.w;
    camera.h = plan.h;
    camera.at = plan.at;
    drawSoon();
  }
  const offsetOf=(name,id)=>{
    if (id === 'home') return mul(splitVector(name), separation);
    if (!exploded) return [0,0,0];
    const selected=views[id][0];
    if (selected==='ArmFR') {
      const heights={MotorBoltsFR:-14, ShoeFR:-8, BellFR:30, StatorFR:18, PropFR:39, PropRetainersFR:46};
      return [0,0,heights[name]||0];
    }
    if (selected==='BellFR') {
      const heights={MotorBoltsFR:-9, BellFR:9, PropFR:44, PropRetainersFR:55};
      return [0,0,heights[name]||0];
    }
    if (name==='NoseBarUpper' && selected===name) return [0,-20,14];
    if (name==='KeelInstalled' && selected===name) return [0,0,-19];
    if (name==='PropRetainersFL' && selected==='PropFL') return [0,0,41];
    if (name==='GPSInstalled' && selected==='GPSCradleInstalled') return [0,0,26];
    if (selected==='GPSCradleInstalled' && name===selected) return [0,0,12];
    if (name===selected) return [0,0,21];
    return [0,0,0];
  };
  const chooseAlpha=(link,id)=>{
    if (!link.visible && !battery) return 0;
    if (id==='home'||views[id][0]===link.name) return 1;
    return context;
  };
  function planView(id) {
    const [name, p, az, el, w, h] = views[id];
    if (id === 'home') {
      // Vertical framing follows the extremes of the swept rotor disks and,
      // when present, the raised pack. Their centrelines separate at different rates.
      const rise = battery ? 49 * separation : 16 * separation - 6 * separation * separation;
      const at = add(p, [0, -4 * separation, rise]);
      return {
        at, az, el: el - 11 * separation, zoom: 1,
        w: w + 41 * separation,
        h: h + (battery ? 126 : 51) * separation
      };
    }
    const at = name ? add(transform(links[name],p),offsetOf(name,id)) : p;
    return {at, az, el, w, h, zoom:1};
  }
  function partSpin(name) {
    if (home() && /^(Bell|Prop|PropRetainers)(FL|FR|RL|RR)$/.test(name)) {
      return /FL|RR/.test(name) ? -phase : phase;
    }
    return rotary() && name === 'BellFR' ? phase : 0;
  }
  function flyTo(id, immediate=false, override = null) {
    if (!ready) return;
    const next = override || planView(id);
    const duration = immediate || reduceMotion ? 0 : 980;
    const origin=camera || next;
    const destination={};
    for (const link of Object.values(links)) {
      const name=link.name;
      destination[name]={
        loc:add(link.loc, offsetOf(name,id)),
        basis:link.basis,
        alpha:chooseAlpha(link,id),
        emphasis: views[id][0] === name ? 1 : 0,
        spin: partSpin(name),
        bare:id!=='home'&&name==='NoseBarUpper'&&views[id][0]===name?0:1
      };
    }
    if (!duration || !camera) {
      flight=null;
      camera=next;
      poses=destination;
      hudAlpha=1;
    } else {
      const travel=Math.hypot(...sub(origin.at,next.at));
      flight={origin, next, start:performance.now(), duration, from:poses, to:destination, travel};
      hudAlpha=0;
    }
    drawSoon();
  }
  function applyFlight(now) {
    if (!flight) return;
    const {origin:a,next:b,start,duration,from,to,travel}=flight;
    const raw=clamp((now-start)/duration,0,1), time=ease(raw);
    const lift=Math.sin(Math.PI*time)*travel*.50;
    const bearing=((b.az-a.az+540)%360+360)%360-180;
    camera={
      at:lerp(a.at,b.at,time),az:a.az+bearing*time,el:mix(a.el,b.el,time),
      w:mix(a.w*a.zoom,b.w*b.zoom,time)+lift,
      h:mix(a.h*a.zoom,b.h*b.zoom,time)+lift*.72,zoom:1,
      roll:mix(a.roll || 0, b.roll || 0, time)
    };
    poses={};
    for (const [name,end] of Object.entries(to)) {
      const begin=from[name];
      const delta = end.spin - begin.spin;
      poses[name] = {
        loc: lerp(begin.loc, end.loc, time), basis: end.basis,
        alpha: mix(begin.alpha, end.alpha, time), bare: mix(begin.bare, end.bare, time),
        spin: begin.spin + Math.atan2(Math.sin(delta), Math.cos(delta)) * time,
        emphasis: mix(begin.emphasis, end.emphasis, time)
      };
    }
    hudAlpha=ease(clamp((raw-.48)/.52,0,1));
    if (raw>=1) {
      camera=b;
      poses=to;
      flight=null;
    }
  }
  // A neutral inspection tint makes the blue zone and orange trace readable even
  // over the original fluorescent props and orange carrier. Assembly colours stay native.
  const inspectionTint = {
    RotorArm: [.30,.395,.50], LowerKeel: [.30,.395,.50], UpperDeck: [.30,.395,.50],
    GPSCradle: [.47,.32,.24], Hurricane3520A: [.32,.45,.26], NoseCrossbar: [.43,.52,.61]
  };
  function modelJobs() {
    const output = [];
    const selected = home() && !flight && (previewKey || pinKey);
    const lit = selected && views[selected]?.[0];
    for (const link of Object.values(links)) {
      const name=link.name, pose=poses[name];
      if (pose.alpha<.001) continue;
      if (!flight) pose.spin = partSpin(name);
      const spin = pose.spin;
      const basis=spin ? spinMatrix(pose.basis,spin) : pose.basis;
      const rot=[0,3,6].flatMap(i=>axis.rotate(basis.slice(i,i+3)));
      const offset=axis.mapPoint(pose.loc);
      for (const part of parts[link.definition]) {
        const alpha=pose.alpha*(part.name==='CrossbarFixings'?pose.bare:1);
        if (alpha<.002) continue;
        const centre=add(offset,vec(rot,part.centre));
        if ((Math.abs(centre[0])-part.radius)*axis.pixels>axis.width/2 ||
            (Math.abs(centre[1])-part.radius)*axis.pixels>axis.height/2) continue;
        const contrast = part.name === 'BellShell' ? [.51,.58,.66] : inspectionTint[link.definition];
        const native = contrast && pose.emphasis > 0 && (zone || focus === 'datum')
          ? lerp(part.colour, contrast, pose.emphasis) : part.colour;
        const tint = lit === link.name ? lerp(native, [.36,.77,1], .50) : native;
        output.push({name, part, rot, offset, alpha, tint, priority: pose.emphasis > .001});
      }
    }
    return output;
  }

  // The overlay canvas is cleared every frame. Its witnesses belong to model space;
  // text and the indicator dial are composed once at display resolution, without trails.
  function path2(points, colour, weight=1.5, dash=[], fill='') {
    if (!points.length) return;
    pen.beginPath();
    pen.moveTo(points[0][0],points[0][1]);
    for (let i=1;i<points.length;i++) pen.lineTo(points[i][0],points[i][1]);
    if (fill) {
      pen.closePath();
      pen.fillStyle=fill;
      pen.fill();
    }
    if (colour) {
      pen.lineWidth=weight;
      pen.strokeStyle=colour;
      pen.setLineDash(dash);
      pen.stroke();
      pen.setLineDash([]);
    }
  }
  function mark2(p, r, fill, outline='', width=1) {
    pen.beginPath();
    pen.arc(p[0],p[1],r,0,TAU);
    pen.fillStyle=fill;
    pen.fill();
    if (outline) {
      pen.lineWidth=width;
      pen.strokeStyle=outline;
      pen.stroke();
    }
  }
  function roundedBox(x,y,w,h,colour,border) {
    pen.beginPath();
    if (pen.roundRect) pen.roundRect(x,y,w,h,6);
    else pen.rect(x,y,w,h);
    pen.fillStyle=colour;
    pen.fill();
    if (border) {
      pen.strokeStyle=border;
      pen.lineWidth=1;
      pen.stroke();
    }
  }
  function label2(text,x,y,colour=ink,size=12,alignment='left',mono=false) {
    pen.fillStyle=colour;
    pen.font=`600 ${size}px ${mono?'"Iosevka Charon Mono", Consolas, monospace':'"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif'}`;
    pen.textAlign=alignment;
    pen.textBaseline='middle';
    pen.fillText(text,x,y);
  }
  function hotspot(label,tip,x,y,id,colour=blue) {
    const compact=axis.width<540;
    pen.font=`600 ${compact?11:12}px "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif`;
    const w=pen.measureText(label).width+(compact?18:24), h=compact?24:29;
    x=clamp(x-w/2,7,axis.width-7-w);
    y=clamp(y-h/2,8,axis.height-8-h);
    const connect=[clamp(tip[0],x,x+w),clamp(tip[1],y,y+h)];
    path2([tip,connect],colour+'c0',1.2);
    mark2(tip,4,'#0c1621',colour,1.8);
    mark2(tip,1.5,colour);
    roundedBox(x,y,w,h,'#0a1526ed',colour+'99');
    label2(label,x+w/2,y+h/2+1,ink,compact?11:12,'center');
    if (id) hitZones.push({x:x-4,y:y-4,w:w+8,h:h+8,id});
  }
  function splitGuides() {
    const col = `rgba(152, 208, 245, ${.48 * separation})`;
    for (const suffix of ['FL', 'FR', 'RL', 'RR']) {
      const a = poses['MotorBolts' + suffix].loc;
      const b = poses['PropRetainers' + suffix].loc;
      path2([axis.project(a), axis.project(b)], col, 1.05, [5, 5]);
    }
    const bottom = poses.KeelInstalled.loc, top = poses.DeckInstalled.loc;
    path2([axis.project(bottom), axis.project(top)], col, 1.05, [5, 5]);
    const tray = poses.GPSCradleInstalled.loc, board = poses.GPSInstalled.loc;
    path2([axis.project(tray), axis.project(board)], col, 1, [4, 4]);
  }
  function homeCallout(key, title, tip, x, y, side) {
    const w = axis.width;
    const h = axis.height;
    const small = w < 590;
    const medium = w < 980;
    const size = small ? 11 : medium ? 12 : 13;
    const highlighted = pinKey === key || (previewKey && views[previewKey][0] === views[key][0]);
    const light = highlighted ? '#c4e8ff' : '#9fb5ce';
    const lineColour = highlighted ? '#61c5ffe0' : '#8fa7c45c';
    const text = highlighted && previewKey && !small ? typeById[previewKey].name.split(' / ')[0] : title;
    pen.font = `${highlighted ? 600 : 520} ${size}px "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif`;
    const tw = pen.measureText(text).width;
    const pad = small ? 5 : 9;
    const tx = clamp(x, tw / 2 + pad + 6, w - tw / 2 - pad - 6);
    const ty = clamp(y, small ? 15 : 20, h - (small ? 15 : 20));
    const start = [tx + side * (tw / 2 + pad), ty];
    const knee = [start[0] + side * (small ? 6 : 19), ty];
    const radius = highlighted ? 5 : 3.5;
    path2([tip, knee, start], lineColour, highlighted ? 1.55 : 0.95);
    if (highlighted) mark2(tip, 11, '#61c5ff28', '#61c5ff80', 1);
    mark2(tip, radius, '#0e1826', highlighted ? '#b7e6ff' : '#6f9ec2', highlighted ? 1.4 : 1.1);
    mark2(tip, radius * .4, highlighted ? '#93d9ff' : '#61c5ffaa');
    if (highlighted || small) {
      roundedBox(tx - tw/2 - pad, ty - 12, tw + 2*pad, 24,
        highlighted ? '#172332f5' : '#0b1422e0', highlighted ? '#61c5ff99' : '');
    }
    pen.save();
    pen.font = `${highlighted ? 600 : 520} ${size}px "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif`;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.lineWidth = 3.6;
    pen.strokeStyle = '#090d16cc';
    if (!highlighted && !small) pen.strokeText(text, tx, ty);
    pen.fillStyle = light;
    pen.fillText(text, tx, ty);
    pen.restore();
    const hitWidth = Math.max(63, tw + 24, pen.measureText(title).width + 24);
    hitZones.push({ x:tx - hitWidth/2, y:ty-18, w:hitWidth, h:36, id:key, cx:tx, cy:ty });
    hitZones.push({ x:tip[0]-12, y:tip[1]-12, w:24, h:24, id:key, cx:tip[0], cy:tip[1] });
  }
  function mapLabels() {
    const w = axis.width, h = axis.height;
    const small = w < 590;
    // Keep leaders near the silhouette as the viewport changes aspect ratio.
    // The rails are fixed while orbiting so the pointer can acquire a moving part.
    const span = clamp(Math.min(w * .42, h * .81), w * .255, w * .44);
    const x1 = w * .5 - span;
    const x2 = w * .5 + span;
    const anchors = {
      sym: [x1 + .12 * span, .255, 1], linie: [x1, .62, 1], rund: [x1 + .27 * span, .88, 1],
      neig: [x2 - .37 * span, .105, -1], para: [x2, .325, -1],
      lauf: [x2, .76, -1], pos: [.5 * w + .05 * span, .925, 1]
    };
    if (small) Object.assign(anchors, {
      sym:[.12*w,.18,1], linie:[.11*w,.65,1], rund:[.23*w,.90,1],
      neig:[.62*w,.08,-1], para:[.86*w,.215,-1],
      lauf:[.89*w,.72,-1], pos:[.62*w,.924,-1]
    });
    for (const [key,title,link,point] of hotspots) {
      const tip = axis.project(transform(poses[link],point));
      if (tip[0] < 0 || tip[1] < 0 || tip[0] > w || tip[1] > h) continue;
      const [x, y, side] = anchors[key];
      homeCallout(key, title, tip, x, h*y, side);
    }
  }
  function frameImage(id) {
    const [t,dia,datums]=preset[id];
    const indicator=frame(2,2,{s:id,value:t.toFixed(2),dia,datums},20);
    const w=indicator.w+4, h=24;
    const markup=`<svg xmlns="http://www.w3.org/2000/svg" width="${w*3}" height="${h*3}" viewBox="0 0 ${w} ${h}">
      <style>.sym path,.sym circle{stroke:#edf5ff;stroke-width:1.3;fill:none}.sym .fillsym{fill:#edf5ff}.framebox{fill:#111e30;stroke:#d1e3f8;stroke-width:1}.frametxt{font:600 11px Arial;fill:#eff7ff}</style>${indicator.svg}</svg>`;
    const item=new Image();
    item.onload=drawSoon;
    item.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(markup);
    cframe={item,w,h};
    return `<svg class="jm-frame" viewBox="0 0 ${w} ${h}" role="img" aria-label="${typeById[id].name}, ${dia?'diameter ':''}${t.toFixed(2)} mm ${datums.join(' ')}">${indicator.svg}</svg>`;
  }
  function anchoredFrame(tip) {
    if (!labels || !cframe || !cframe.item.naturalWidth) return;
    if (tip[0]<0 || tip[0]>axis.width || tip[1]<0 || tip[1]>axis.height) return;
    const scale=axis.width<480?1.08:1.45;
    const w=cframe.w*scale,h=cframe.h*scale;
    const right=tip[0]<axis.width*.45 && !rotary();
    const x=right ? axis.width-w-15 : 15;
    const y=tip[1]<axis.height*.21 ? axis.height-h-21 : 20;
    const from=[right?x:x+w,y+h/2];
    path2([from,[from[0]+(right?-14:14),from[1]],tip],'#f0f6ffcc',1.15);
    mark2(tip,3.4,'#0c1420',ink,1.6);
    pen.drawImage(cframe.item,Math.round(x),Math.round(y),w,h);
  }
  const ringZ=(xyz,r)=>turns(86,a=>[xyz[0]+r*Math.cos(a),xyz[1]+r*Math.sin(a),xyz[2]]);
  const ringX=(x,r)=>turns(86,a=>[x,r*Math.cos(a),r*Math.sin(a)]);
  function teachingView() {
    const pose=poses[views[focus][0]];
    const project=p=>axis.project(transform(pose,p));
    const trace=(pts,colour,weight=1.5,dash=[],fill='')=>{
      const selected = colour === red && pts.length > 5 && revealAmount < 1
        ? pts.slice(0, Math.max(2, Math.ceil(pts.length * revealAmount))) : pts;
      path2(selected.map(project),colour,weight,dash,fill);
    };
    const panel=(pts,fill='#5ebafa22')=>trace(pts,blue,1.3,[],fill);
    const dot3=(point,colour,r=3.2)=>mark2(project(point),r,colour,'#142233',1);
    const frameAt=p=>anchoredFrame(project(p));
    const guide=(label,point,dx,dy,col=blue,key=null)=>{
      if (!labels) return;
      const tip=project(point);
      if (tip[0]<0||tip[1]<0||tip[0]>axis.width||tip[1]>axis.height) return;
      hotspot(label,tip,tip[0]+dx,tip[1]+dy,key,col);
    };
    const s=simulation, f=s.f, t=s.t;
    const cylinder=(a,b,width)=>{
      if (revealAmount < 1) b = b.map((p,i) => lerp(a[i],p,revealAmount));
      panel(a,'#52b7fa11');
      panel(b,'#52b7fa1c');
      for (let i=0;i<86;i++) {
        const quad=[a[i],a[i+1],b[i+1],b[i]];
        trace(quad,'',0,[],'#60c5ff12');
        if (i%width===0) trace([a[i],b[i]],'#7aceff80',.9);
      }
    };
    const limits=(a,b)=>{
      if (revealAmount < 1) {
        const count = Math.max(2, Math.ceil(a.length * revealAmount));
        a = a.slice(0,count);
        b = b.slice(0,count);
      }
      trace(a,blue,1.6);
      trace(b,blue,1.6);
      trace([...a,...b.slice().reverse()],'',0,[],'#61c5ff26');
    };
    if (focus==='datum') {
      const colours=[datumStep>=1?green:blue,datumStep>=2?green:blue,datumStep>=3?green:blue];
      trace(model.features.arm,colours[0],1.8,[],datumStep>=1?'#76d5ad20':'#61c5ff18');
      trace(ringZ([0,0,4.03],2.70),colours[1],2.8);
      trace(ringZ([-53,0,4.03],1.55),colours[2],2.8);
      trace(ringZ([4.5,-4.5,4.04],1.1),red,2.6);
      if (datumStep>=2) trace([[0,0,-3],[0,0,12]],green,1.65,[5,3]);
      if (datumStep>=3) trace([[-53,0,4.12],[11,0,4.12]],green,1.9,[7,4]);
      guide('A · Face',[-25,-3,4],-9,57,colours[0],'@0');
      guide('B · Centre',[0,0,4],0,-68,colours[1],'@1');
      guide('C · Index',[-53,0,4],0,-68,colours[2],'@2');
      return;
    }
    if (!zone) {
      frameAt(views[focus][1]);
      return;
    }
    if (isBore()) {
      const amp=10, x=4.5, y=-4.5;
      const centre=x+(lesson==='recht'?s.e*amp:0);
      const radius=t*amp/2;
      const a=ringZ([centre,y,0],radius), b=ringZ([centre,y,4],radius);
      for (const [cx,cy,dia] of model.features.pattern) {
        if (Math.hypot(cx,cy)>10) continue;
        const selected=cx===x && cy===y;
        trace(ringZ([cx,cy,4.03],dia/2),selected?'#fcfdff':'#a8bdd284',selected?1.8:1.05);
      }
      if (lesson==='recht') {
        panel([[-5,-9,4], [9,-9,4], [9,3,4],[-5,3,4],[-5,-9,4]],'#6dc8ff13');
        guide('A',[-2,-6,4],-45,-49);
      }
      cylinder(a,b,22);
      trace([[centre,y,-1.75],[centre,y,6.4]],blue,1.3,[5,4]);
      const lower=[x+(s.e-s.delta/2)*amp,y,0];
      const upper=[x+(s.e+s.delta/2)*amp,y,4];
      trace([lower,upper],red,2.8);
      dot3(lower,red);
      dot3(upper,red,4.1);
      guide('Axis',upper,55,-43,red);
      if (lesson==='pos') guide('B',[0,0,4],-52,-53);
      frameAt([x,y,4.2]);
    } else if (lesson==='eben'||lesson==='para') {
      const parallel=lesson==='para';
      const outline=model.features[parallel?'deck':'arm'];
      const amp=parallel?35:29;
      const h=parallel?2:4;
      const top=outline.map(([x,y])=>[x,y,h+amp*t/2]);
      const bottom=outline.map(([x,y])=>[x,y,h-amp*t/2]);
      panel(top);
      panel(bottom,'#60bdfb0e');
      trace(outline,'#ceddf377',1);
      if (parallel) {
        const under=outline.map(([x,y])=>[x,y,0]);
        trace(under,'#adcbec',1.4,[4,3]);
        for (const x of [-7.8,7.8]) {
          trace(range(30).map(i=>[x,-40.4+i*101.9/29,h+amp*f*(i/29-.5)]),red,2.2);
        }
        guide('A · underside',[14,42,0],39,44);
        frameAt([8,-25,h]);
      } else {
        for (const y of [-3.1,3.1]) {
          const line=range(88).map(i=>{
            const u=i/87;
            return [-63+u*76,y,h+amp*f*.5*Math.cos(TAU*u)*(y>0?1:-1)];
          });
          trace(line,red,2.2);
        }
        frameAt([-27,-2,h]);
      }
    } else if (lesson==='neig') {
      const scale=11, normal=[Math.SQRT1_2,Math.SQRT1_2,0];
      const p=model.features.corner;
      const face=z=>p.map(q=>add(q,mul(normal,z)));
      panel(face(scale*t/2));
      panel(face(-scale*t/2));
      trace(model.features.rear,ink,1.7,[],'#daeaff16');
      const displaced=p.map(q=>add(q,mul(normal,scale*f*(q[2]/2-.5))));
      trace(displaced,red,2.5,[],'#ff715120');
      guide('A · rear',[3.9,61,1],21,58);
      guide('45°',[13,60.7,2],12,-56);
      frameAt([13,60.7,1]);
    } else if (lesson==='sym') {
      const amp=29;
      const face=x=>[[x,-9.2,.7],[x,9.2,.7],[x,9.2,3.9],[x,-9.2,3.9],[x,-9.2,.7]];
      panel(face(t/2*amp));
      panel(face(-t/2*amp));
      trace(face(f/2*amp),red,2.3,[],'#ff846a24');
      trace(face(0),ink,1.2,[5,5]);
      for (const x of [-9.2,9.2]) trace([[x,-9.2,3.9],[x,9.2,3.9]],ink,1.55);
      for (const x of [-10.8,10.8]) trace([[x,-10,3.9],[x,10.8,3.9]],blue,2.2);
      guide('A · centre',[0,-8,3.9],40,-43);
      frameAt([0,8,3.9]);
    } else if (lesson==='gerad') {
      const amp=18;
      const curve=offset=>range(66).map(i=>{
        const u=i/65;
        const r=2.6+amp*offset(u);
        return [-11.75+23.5*u,-r*.6,r*.8];
      });
      limits(curve(()=>-t/2),curve(()=>t/2));
      trace(curve(u=>f*(.5-4*(u-.5)*(u-.5))),red,2.4);
      frameAt([0,-1.56,2.08]);
    } else if (lesson==='rund'||lesson==='zyl') {
      const amp=11;
      const cylindrical=lesson==='zyl';
      const sections=cylindrical?range(7).map(i=>i/6):[.51];
      if (cylindrical) {
        for (const r of [2.6-amp*t/2,2.6+amp*t/2]) cylinder(ringX(-11.75,r),ringX(11.75,r),21);
      } else {
        const x=.01*23.5;
        limits(ringX(x,2.6-amp*t/2),ringX(x,2.6+amp*t/2));
      }
      for (const u of sections) {
        const ring=turns(105,a=>{
          const r=2.6+amp*f*(cylindrical?u-.5:Math.cos(3*a)/2);
          return [-11.75+23.5*u,r*Math.cos(a),r*Math.sin(a)];
        });
        trace(ring,red,cylindrical?1.55:2.4);
      }
      frameAt([0,0,2.6]);
    } else if (lesson==='koax') {
      const amp=18;
      cylinder(ringX(-12,t*amp/2),ringX(12,t*amp/2),21);
      trace([[-14,0,0],[14,0,0]],ink,1.3,[7,3]);
      trace([[-12,-amp*f/2,0],[12,-amp*f/2,0]],red,2.5);
      trace(ringX(12,1.10),ink,1.6);
      trace(ringX(11.75,2.6),blue,1.8);
      guide('A · outside',[7,0,2.6],42,-54);
      frameAt([12,0,0]);
    } else if (lesson==='linie'||lesson==='flaeche') {
      const skin=lesson==='flaeche', amp=skin?4.2:6;
      const rows=skin?[1,2,3,4,5,6]:[4];
      const bands=[];
      for (const index of rows) {
        const profile=model.features.blade[index];
        const count=profile.length-1;
        function displaced(amount) {
          return profile.map(([x,y,z],i)=>{
            const before=profile[(i+count-1)%count], after=profile[(i+1)%count];
            const dy=after[1]-before[1], dz=after[2]-before[2];
            const factor=amount(i/count)*amp/(Math.hypot(dy,dz)||1);
            return [x,y-dz*factor,z+dy*factor];
          });
        }
        const a=displaced(()=>-t/2), b=displaced(()=>t/2);
        bands.push([a,b]);
        limits(a,b);
        trace(displaced(u=>f/2*Math.cos(TAU*3*u)),red,skin?1.35:2.1);
      }
      if (skin) {
        for (const i of [0,8,16,24,32,40,48,56,64,72]) {
          trace(bands.map(([row])=>row[i]),'#77cfff99',1);
        }
      }
      frameAt(model.features.blade[4][21]);
    } else if (rotary()) {
      runoutView(pose,s);
    }
  }

  // Keep the probe fixed to the fixture. Only the bell and its synthetic surface rotate.
  // A ramp in z separates total run-out from the result of a single circular trace.
  function runoutView(pose, s) {
    const total=lesson==='gesamt';
    const level=total ? .5-.5*Math.cos(phase/3) : .5;
    const height=u=>3.72+u*5.52;
    const gain=14;
    const world=p=>axis.project(add(pose.loc,p));
    const polar=(r,a,u)=>world([r*Math.cos(a),r*Math.sin(a),height(u)]);
    const surface=(a,u)=>10.05 + gain*jm35Reading(a-phase,u,s);
    const ordinate=jm35Reading(phase,level,s);
    const nominal=(r,u)=>turns(110,a=>polar(r,a*revealAmount,u));
    const low=10.05-s.t*gain/2, high=10.05+s.t*gain/2;
    path2([world([0,0,-2]),world([0,0,18])],ink,1.3,[7,4]);
    path2(nominal(8.60,0),'#acddff9c',1.15,[6,4]);
    for (const u of total ? [0,1] : [level]) {
      const a=nominal(low,u), b=nominal(high,u);
      path2([...a,...b.slice().reverse()],'',0,[],'#62c5ff44');
      path2(a,blue,1.35);
      path2(b,blue,1.35);
    }
    if (total) {
      for (const i of range(14)) {
        const a=i*TAU/14;
        path2([polar(high,a,0),polar(high,a,1)],'#61c5ff6b',1);
      }
    }
    const ring=turns(128,a=>polar(surface(a,level),a,level));
    path2(ring,red,2.25);
    const p=ring[0];
    const stem=world([14.0,0,height(level)]);
    path2([p,stem],'#202c3d',7);
    path2([p,stem],'#d5dfeb',3.8);
    mark2(p,4.9,'#fbbe76','#182437',1.3);
    const w=axis.width, h=axis.height;
    const radius=clamp(w*.075,29,52);
    const centre=[w-radius-21,Math.max(radius+20,h*.205)];
    const [cx,cy]=centre;
    path2([stem,[cx,stem[1]],[cx,cy]],'#223047',8);
    path2([stem,[cx,stem[1]],[cx,cy]],'#c2d0de',3.8);
    mark2(stem,4.4,'#485e79','#aec2d7',1.25);
    mark2(centre,radius+2,'#081120','#b8c9da',2);
    const pointer=(r,a)=>[cx+Math.sin(a)*r,cy-Math.cos(a)*r];
    for (let i=-20;i<=20;i++) {
      const a=i*degree*6;
      path2([pointer(radius-4,a),pointer(radius-(i%5?8:13),a)],i%5?'#77889e':ink,i%5?1:1.6);
    }
    label2('0',cx,cy-radius+17,ink,9,'center');
    path2([centre,pointer(radius-10,clamp(ordinate/.09,-1,1)*degree*120)],red,2.4);
    mark2(centre,3,red);
    label2((ordinate < -1e-9 ? '−' : ordinate > 1e-9 ? '+' : '') + n(Math.abs(ordinate)), cx, cy + radius * .56, ink, radius > 38 ? 12 : 9, 'center', true);
    if (labels) {
      const tip=world([0,0,15.6]);
      hotspot('A · axis',tip,tip[0]-50,tip[1]-34,null,blue);
    }
    // Attach the radial callout to a point on the actual Ø20.10 outer land.
    anchoredFrame(polar(10.05, -2.1, level));
  }

  function drawRunoutChart(s) {
    const total = lesson === 'gesamt';
    const level = total ? .5 - .5 * Math.cos(phase / 3) : .5;
    const ordinate = jm35Reading(phase, level, s);
    const chart=$('#jm-plot');
    if (!chart) return;
    const maxSpan=Math.max(.04, s.ecc+s.slope+.006);
    const y=v=>44-32*v/maxSpan;
    const makeCurve=u=>turns(96,(a,t)=>[10+t*304,y(jm35Reading(a,u,s))]);
    const d=coords=>coords.map(([x,y],i)=>`${i?'L':'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
    const a=((phase%TAU)+TAU)%TAU;
    const x=10+a/TAU*304;
    const band=total?`<path d="${d([...makeCurve(0),...makeCurve(1).reverse()])}Z" fill="#64bcf22a" stroke="#65bffc8a" stroke-width=".65"/>`:'';
    const lower=y(-s.t*.5), upper=y(s.t*.5);
    chart.innerHTML=`<rect x="10" y="${upper}" width="304" height="${lower-upper}" fill="#5fc7ff0f"/>
      <path d="M10 ${upper}H314 M10 ${lower}H314" stroke="${blue}" stroke-dasharray="3 4" fill="none"/>
      <path d="M10 44H314 M162 6V81" stroke="#384c66"/>
      ${band}<path d="${d(makeCurve(level))}" stroke="${red}" stroke-width="2.1" fill="none"/>
      <path d="M${x} 6V81" stroke="#bfcad9" stroke-width="1.1"/>
      <circle cx="${x}" cy="${y(ordinate)}" r="3.7" fill="${red}" stroke="#fff"/>`;
    $('#jm-read').textContent=`${Math.round(a/degree)}° · ${n(ordinate)} mm`;
    $('#jm-z').textContent=total ? `Station ${(level*5.52).toFixed(2)} / 5.52 mm` : 'Single station';
  }

  // The interface keeps the inspection and the guide's frame builder separate:
  // no edited values are represented as released limits for this model.
  function control(key, title, max, step=.005) {
    return `<label class="jm-slider"><span>${title}</span><output data-value="${key}">${n(simulation[key])}</output>
      <input type="range" min="0" max="${max}" step="${step}" data-input="${key}" value="${simulation[key]}"></label>`;
  }
  const icon = (key, size = 16) => `<svg class="ico" width="${size}" height="${size}" aria-hidden="true" viewBox="0 0 24 24"><use href="#ico-${key}"/></svg>`;
  const strip = $('#jm-symbols');
  const tooltip = $('#jm-tooltip');
  const narrow = matchMedia('(max-width: 900px)');
  const touchLayout = matchMedia('(hover: none), (pointer: coarse)');
  const phonePlot = matchMedia('(max-width: 535px)');
  function dockPlot() {
    const chart = $('#jm-plot-area');
    if (phonePlot.matches) $('.view-base').before(chart);
    else stage.append(chart);
  }
  phonePlot.addEventListener?.('change', dockPlot);
  dockPlot();
  let menuOpener = null;
  let previewKey = '';
  let pinKey = '';
  let persistentNames = touchLayout.matches;
  const groupName = t => GROUPS.find(g => g.id === t.group).name.replace(' tolerances', '');

  function renderIndex() {
    const groups = GROUPS.map(group => ({
      ...group, types: TYPES.filter(t => t.group === group.id)
    }));
    $('#jm-topic').innerHTML = `<option value="home">Assembly</option><option value="datum">Datum setup</option>` +
      groups.map(g => `<optgroup label="${g.name}">${g.types.map(t => `<option value="${t.id}">${t.name}</option>`).join('')}</optgroup>`).join('') +
      `<optgroup label="ISO 8015">${PRINCIPLES.map(p => `<option value="p${p.n}">${p.n} · ${p.name}</option>`).join('')}</optgroup>`;
    $('#jm-clauses').innerHTML = PRINCIPLES.map(p =>
      `<button data-go="p${p.n}"><span>${p.n}</span>${p.name}</button>`).join('');
    strip.innerHTML = groups.map(group => `
      <div class="jm-group" data-group="${group.id}" role="group" aria-label="${group.name}">
        <div class="group-name">${group.name.replace(' tolerances','')}</div>
        <div class="group-buttons">${group.types.map(t => `<button data-go="${t.id}" data-ready disabled
          aria-label="${t.name} · ${station[t.id].feature}" aria-pressed="false">
          ${symbolSvg(t.id, 26)}<span class="type-name">${t.name.split(' / ')[0]}</span>
        </button>`).join('')}</div>
      </div>`).join('');
    toggleNames(persistentNames);
  }
  function toggleNames(show) {
    persistentNames = show;
    $('.ribbon').classList.toggle('with-names', show);
    $('#jm-names').setAttribute('aria-pressed', String(show));
    $('#jm-names').title = show ? 'Use symbols only' : 'Show all tolerance names';
  }
  function previewSymbol(button) {
    if (!ready || !button) return;
    const key = button.dataset.go;
    if (previewKey === key) return;
    previewKey = key;
    pinKey = '';
    const item = typeById[key];
    tooltip.innerHTML = `<b>${item.name}</b><span>${station[key].feature}</span>`;
    tooltip.hidden = false;
    const bounds = button.getBoundingClientRect();
    const parent = $('.ribbon').getBoundingClientRect();
    const w = tooltip.offsetWidth;
    const left = clamp(bounds.left + bounds.width / 2 - parent.left - w / 2, 0, parent.width - w);
    tooltip.style.left = left + 'px';
    tooltip.style.bottom = (parent.bottom - bounds.top + 9) + 'px';
    drawSoon();
  }
  function clearPreview() {
    tooltip.hidden = true;
    if (!previewKey && !pinKey) return;
    previewKey = '';
    pinKey = '';
    drawSoon();
  }
  strip.addEventListener('pointerover', event => {
    if (event.pointerType !== 'touch') previewSymbol(event.target.closest('button'));
  });
  strip.addEventListener('pointerout', event => {
    if (event.target.closest('button') !== event.relatedTarget?.closest?.('button')) clearPreview();
  });
  strip.addEventListener('focusin', event => {
    if (event.target.matches(':focus-visible')) previewSymbol(event.target.closest('button'));
  });
  strip.addEventListener('focusout', clearPreview);
  glass.addEventListener('pointerleave', clearPreview);
  window.addEventListener('resize', clearPreview);

  function hideMenu(restore = false) {
    if (!menuOpener) return;
    const old = menuOpener;
    menuOpener = null;
    $('#' + old.dataset.menu).hidden = true;
    old.setAttribute('aria-expanded', 'false');
    if (restore) old.focus({preventScroll: true});
  }
  function showMenu(button) {
    const toggled = menuOpener === button;
    hideMenu();
    if (toggled) return;
    if (tour) stopTour();
    clearPreview();
    menuOpener = button;
    const sheet = $('#' + button.dataset.menu);
    sheet.hidden = false;
    button.setAttribute('aria-expanded', 'true');
  }
  document.addEventListener('pointerdown', event => {
    if (!event.target.closest('.menu-anchor')) hideMenu();
  });
  document.addEventListener('focusin', event => {
    if (menuOpener && !menuOpener.parentElement.contains(event.target)) hideMenu();
  });
  container.addEventListener('keydown', event => {
    if (!menuOpener || !['ArrowUp', 'ArrowDown'].includes(event.key) || event.target.matches('input, select')) return;
    const items = [...menuOpener.parentElement.querySelectorAll('.popup button:not([hidden])')];
    if (!items.length) return;
    event.preventDefault();
    const index = items.indexOf(document.activeElement);
    const next = index < 0 ? (event.key === 'ArrowUp' ? items.length - 1 : 0) :
      (items.length + index + (event.key === 'ArrowDown' ? 1 : -1)) % items.length;
    items[next].focus();
  });
  function renderIntro() {
    $('#jm-core').replaceChildren();
    $('#jm-specimen').textContent = 'ISO 1101';
    const [t, dia, datums] = preset.pos;
    loadExample('pos', t.toFixed(2), dia, datums, false);
  }
  function renderSetup() {
    const prompts=[
      'First choose the broad seating face. This fixes height and two rotations.',
      'Now choose the central Ø5.40 bore under the motor. It establishes the in-plane origin.',
      'Choose the inboard Ø3.10 hole to fix the last rotation about B.',
      'All six rigid-body freedoms are constrained in this idealised teaching setup. C sets the direction from the inboard bore towards B.'
    ];
    $('#jm-core').innerHTML=`
      <h3>Establish A | B | C</h3>
      <p>Pick the highlighted datum features in order, either in the view or below.</p>
      <div class="jm-datum-list">${['Top seating face','Central relief bore','Inboard fixing hole'].map((name,i)=>
        `<button data-step="${i}" class="${datumStep>i?'completed':''}"><b>${'ABC'[i]}</b> ${name} <span>${datumStep>i?'✓':['−3','−2','−1'][i]+' DOF'}</span></button>`).join('')}</div>
      <div class="jm-metric"><span>Remaining degrees of freedom</span><strong>${[6,3,1,0][datumStep]}</strong></div>
      <p class="jm-insight" id="jm-hint" role="status">${prompts[datumStep]}</p>
      <div class="jm-buttons"><button data-action="restart">Reset</button><button data-go="pos" class="jm-primary">Check position →</button></div>`;
  }
  function tryDatum(i) {
    if (datumStep===3) return;
    if (i!==datumStep) {
      $('#jm-hint').textContent=`Select ${'ABC'[datumStep]} next. ${['Start from the seating plane.','Locate the centre before clocking.','The last bore removes rotation about B.'][datumStep]}`;
      return;
    }
    datumStep++;
    renderSetup();
    drawSoon();
  }
  // Three general schematics for just the active characteristic, paired with its
  // actual inspection station. Switching a figure does not call choose() or flyTo().
  function renderReference(id, role, story, showContext) {
    const t = typeById[id];
    const group = GROUPS.find(g => g.id === t.group);
    const site = station[id];
    const related = PRINCIPLES.filter((_, i) => cases8015[i].type === id);
    const illustrations = [
      {
        key: 'draw', title: 'Callout',
        context: showContext ? '' : `<b>${site.question}</b><p>${site.description}</p>`,
        rule: `<b>Tolerated feature</b><p>${t.element}</p><p>${t.note}</p>`
      }, {
        key: 'zone', title: 'Zone',
        context: `<b>${group.name} · ${DATUM_TEXT[t.datum]}</b><p>${group.rule}</p>`,
        rule: `<b>Zone shape</b><p>${t.zone}</p>${t.includes === '—' ? '' : `<b>Also controls</b><p>${t.includes}</p>`}`
      }, {
        key: 'dev', title: 'Deviation',
        context: `<b>How to inspect</b><p>${site.method}</p><b>Watch for</b><p>${site.caution}</p>`,
        rule: `<b>Inspection methods</b><p>${t.check}</p>`
      }
    ];
    $('#jm-notes').innerHTML = `
      <div class="jm-figure-switch segments" role="group" aria-label="Illustration for ${t.name}">
        ${illustrations.map((v, i) => `<button data-figure="${v.key}" aria-pressed="${!i}" aria-controls="jm-fig-${v.key}">${v.title}</button>`).join('')}
      </div>
      ${illustrations.map((v, i) => `<div id="jm-fig-${v.key}" class="jm-reference-view" ${i ? 'hidden' : ''}>
        <figure>${FIG[id][v.key]()}<figcaption>Generic diagram · not JM3.5 dimensions</figcaption></figure>
        ${v.context ? `<div class="jm-context-note">${v.context}</div>` : ''}
        <div class="jm-rule">${v.rule}</div>
      </div>`).join('')}
      ${role ? `<div class="jm-context-note"><b>${story.question}</b><p>${story.tip}</p></div>` : ''}
      ${!role && related.length ? `<div class="jm-related"><b>On this feature · ISO 8015</b>
        ${related.map(p => `<button data-go="p${p.n}"><span>${p.n}</span> ${p.name}</button>`).join('')}</div>` : ''}`;
  }
  function selectDrawing(key) {
    for (const button of $$('[data-figure]')) {
      const selected = button.dataset.figure === key;
      button.setAttribute('aria-pressed', String(selected));
      $('#' + button.getAttribute('aria-controls')).hidden = !selected;
    }
  }
  const paired = PAIRED;
  function verdictIcon(pass) {
    return `${icon(pass ? 'check' : 'close', 13)}${pass ? 'PASS' : 'FAIL'}`;
  }
  function animateElement(element, keyframes, duration = 255) {
    if (reduceMotion || !element?.animate) return;
    for (const animation of element.getAnimations()) animation.cancel();
    element.animate(keyframes, {duration, easing: 'cubic-bezier(.2,.65,.3,1)'});
  }
  function rangeFill(input) {
    const min = Number(input.min || 0);
    const max = Number(input.max || 100);
    input.style.setProperty('--level', `${100 * (Number(input.value) - min) / (max - min)}%`);
  }
  function updateRanges() {
    for (const item of $$('input[type="range"]')) rangeFill(item);
  }
  function renderLesson() {
    const id = lesson;
    const t = typeById[id];
    const role = principle >= 0 ? PRINCIPLES[principle] : null;
    const story = role ? cases8015[principle] : null;
    const partner = paired[id];
    const [limit, dia, datums] = preset[id];
    $('#jm-specimen').innerHTML = frameImage(id);
    loadExample(id, limit.toFixed(2), dia, datums, true);
    const showContext = !role && !partner;
    const lead = role ? `
      <h3>${role.name}</h3><p>${role.text}</p>
      <p class="application"><b>${t.name}</b> · ${story.answer}</p>` : `
      <h3>${t.name}</h3><p>${more[id]}</p>`;
    let inputs = '';
    if (isBore()) {
      inputs = `<div class="jm-examples segments" role="group" aria-label="Bore simulation presets">
        <button data-pair="0,0">Nominal</button><button data-pair=".06,0">Offset</button>
        <button data-pair="0,.04">Tilt</button><button data-pair=".2,0">Contact</button>
      </div>
      ${control('e', 'Midpoint shift', .24)}
      ${control('delta', 'End-to-end lean', .08)}`;
    } else if (rotary()) {
      inputs = `${control('ecc', 'Radial amplitude', .05, .001)}${control('slope', 'Half taper', .035, .001)}`;
    } else {
      inputs = control('f', 'Deviation', Number((simulation.t * 2).toFixed(3)), .001);
    }
    // The main reading is the active check; the live second row is itself the switch.
    const compare = partner ? `
      <div class="comparison">
        <div class="compare-head"><span class="micro">Live comparison</span><span>${isBore() ? 'Same bore' : 'Same surface'}</span></div>
        <button id="jm-both" data-go="${partner}" title="Apply ${typeById[partner].name} to the same geometry and keep this view">
          <span class="compare-name">${symbolSvg(partner, 18)}${typeById[partner].name}</span>
          <span class="compare-result"></span>${icon('swap', 16)}
          <span class="compare-values"></span>
        </button>
        ${isBore() ? '<div id="jm-gap"></div>' : ''}
      </div>` : '';
    const main = $('#jm-core');
    main.innerHTML = `
      <div class="what">${lead}</div>
      <div id="jm-metric" role="status" aria-label="Simulated result" aria-atomic="true">
        <div class="readout">
          <div><span>Deviation <i>f</i></span><strong id="jm-value"></strong><small>mm</small></div>
          <div class="limit"><span>Limit <i>t</i></span><strong id="jm-limit">${n(limit)}</strong><small>mm</small></div>
          <b class="status-pill" id="jm-decision"></b>
        </div>
        <div class="rail" aria-hidden="true"><div class="rail-base"></div><div class="amount"></div><div class="excess"></div><i></i><em></em></div>
        <div class="scale"><span>0</span><b id="jm-margin"></b><span id="jm-max"></span></div>
        <p id="jm-reason"></p>
      </div>
      <div class="adjust">${inputs}</div>
      ${compare}
      ${role ? `<button class="inline-link" data-go="${id}">Inspect ${t.name.toLowerCase()} ${icon('next', 14)}</button>` : ''}
      ${showContext ? `<div class="jm-case-note"><b>${station[id].question}</b><p>${station[id].description}</p></div>` : ''}`;
    renderReference(id, role, story, showContext);
    refreshValues();
    animateElement(main, [{opacity:.35,transform:'translateY(5px)'}, {opacity:1,transform:'translateY(0)'}], 235);
  }
  function updateBoreSection(s) {
    const fixed = lesson === 'pos';
    const centre = fixed ? 0 : s.e;
    const start = s.e - s.delta / 2;
    const end = s.e + s.delta / 2;
    const extent = Math.max(.74 * s.t, Math.abs(start - centre), Math.abs(end - centre));
    const y = offset => 37 - (offset - centre) * 29 / extent;
    const top = y(centre + s.t / 2);
    const bottom = y(centre - s.t / 2);
    const signed = number => (number < -1e-9 ? '−' : number > 1e-9 ? '+' : '') + n(Math.abs(number));
    const startY = y(start), endY = y(end);
    const plot = $('#jm-slice');
    plot.innerHTML = `
      <rect x="55" y="${top}" width="251" height="${bottom - top}" fill="#61c5ff1a"/>
      <path d="M55 ${top}H306 M55 ${bottom}H306" stroke="${blue}" stroke-width="1.3"/>
      <path d="M49 37H311" stroke="#91a2b8" stroke-dasharray="5 4"/>
      <path d="M55 5V70 M306 5V70" stroke="#6d829e" stroke-width=".9"/>
      <path d="M55 ${startY}L306 ${endY}" fill="none" stroke="${red}" stroke-width="2.25"/>
      <circle cx="55" cy="${startY}" r="3.4" fill="${red}" stroke="#fff"/>
      <circle cx="306" cy="${endY}" r="3.4" fill="${red}" stroke="#fff"/>
      <g font-size="10.5" font-family="Iosevka Charon Mono, Consolas, monospace" text-anchor="end" fill="${blue}">
        <text x="45" y="${top + 3.5}">${signed(centre + s.t / 2)}</text>
        <text x="45" y="${bottom + 3.5}">${signed(centre - s.t / 2)}</text>
      </g>
      <g font-size="11" font-family="Segoe UI, system-ui, sans-serif" fill="#b7c6db">
        <text x="55" y="84">0 · base</text>
        <text x="180" y="84" text-anchor="middle">Depth (mm)</text>
        <text x="306" y="84" text-anchor="end">4 · face A</text>
      </g>`;
    $('#jm-slice-title').textContent = fixed ? 'Fixed zone' : 'Zone follows midpoint';
    plot.setAttribute('aria-label', `Magnified axis section. X offset at underside: ${n(start)} mm, at face A: ${n(end)} mm. Zone from ${n(centre-s.t/2)} to ${n(centre+s.t/2)} mm.`);
  }
  function refreshValues() {
    if (home() || focus === 'datum') return;
    const s = simulation;
    const result = inspectJM35(lesson, s);
    for (const input of $$('[data-input]')) {
      const key = input.dataset.input;
      input.value = s[key];
      const value = n(s[key]);
      input.setAttribute('aria-valuetext', value + ' millimetres');
      $(`[data-value="${key}"]`).textContent = value;
      rangeFill(input);
    }
    for (const button of $$('[data-pair]')) {
      const [x, y] = button.dataset.pair.split(',').map(Number);
      button.setAttribute('aria-pressed', String(x === s.e && y === s.delta));
    }
    if (isBore()) {
      updateBoreSection(s);
      const gap = result.gap;
      $('#jm-gap').textContent = gap === null ? 'Local gap · parallel axes only' :
        `${gap < -1e-9 ? 'Nominal overlap' : 'Local gap'} · ${n(Math.abs(gap))} mm`;
    }
    const metric = $('#jm-metric');
    const oldStatus = metric.dataset.status;
    const status = result.passes ? 'pass' : 'fail';
    metric.dataset.status = status;
    const decision = $('#jm-decision');
    if (oldStatus !== status) {
      decision.innerHTML = verdictIcon(result.passes);
      if (oldStatus) animateElement(decision, [{transform:'scale(.94)'},{transform:'scale(1.065)',offset:.4},{transform:'scale(1)'}]);
    }
    const diff = result.f - s.t;
    const margin = Math.abs(diff) < 1e-9 ? 'At limit' : `${n(Math.abs(diff))} mm ${result.passes ? 'within limit' : 'over limit'}`;
    $('#jm-value').textContent = n(result.f);
    $('#jm-margin').textContent = margin;
    $('#jm-reason').textContent = comparisonText(lesson, result);
    // Start with twice the permissible deviation. Extend the axis for a larger error,
    // so a failed measurement is never clipped or drawn on the wrong side of the tick.
    const max = Math.max(2 * s.t, Math.ceil(result.f * 1100 - 1e-9) / 1000);
    $('#jm-max').textContent = n(max);
    metric.style.setProperty('--reading', `${100 * result.f / max}%`);
    metric.style.setProperty('--tick', `${100 * s.t / max}%`);
    const partner = paired[lesson];
    if (partner) {
      const limit = preset[partner][0];
      const other = inspectJM35(partner, { ...s, t:limit });
      const button = $('#jm-both');
      button.dataset.status = other.passes ? 'pass' : 'fail';
      $('.compare-result').innerHTML = verdictIcon(other.passes);
      $('.compare-values').textContent = `${n(other.f)} mm ${other.passes ? '≤' : '>'} ${n(limit)} mm`;
      button.setAttribute('aria-label', `Switch to ${typeById[partner].name}, deviation ${n(other.f)} mm, limit ${n(limit)} mm, ${other.passes ? 'pass' : 'fail'}`);
    }
    drawSoon();
  }
  const inspector = $('#jm-aside');
  const shell = $('.instrument-shell');
  const folds = $$('.jm-fold');
  let requestedTool = '';
  let toolName = '';
  let lastTrigger = null;
  let coreScroll = 0;
  function updateAddress() {
    const key = home() && !toolName ? '' : '/' + targetKey;
    const destination = '#drone' + key + (toolName ? '/' + toolName : '');
    if (destination !== location.hash && (location.hash || key)) history.replaceState(null, '', destination);
  }
  function syncPanel() {
    const active = Boolean(toolName || !home());
    shell.inert = !active;
    container.classList.toggle('with-inspector', active);
    container.classList.toggle('is-home', home());
    container.classList.toggle('is-datum', focus === 'datum');
    container.dataset.tool = toolName;
    inspector.classList.toggle('reading', Boolean(toolName));
    $('.instrument-head').hidden = Boolean(toolName);
    $('#jm-core').hidden = Boolean(toolName || home());
    $('.jm-accessories').hidden = !toolName && focus === 'datum';
    for (const fold of folds) {
      const key = fold.dataset.tool;
      if (toolName) fold.hidden = key !== toolName;
      else fold.hidden = key === 'drawings' ? home() || focus === 'datum' :
        key === 'envelope' ? !envelopeTopics.has(targetKey) : false;
    }
    $('#jm-more').classList.toggle('current', !!toolName);
    $('[data-open="drawings"]').hidden = home() || focus === 'datum';
    updateAddress();
  }
  function showTool(name, userAction = false) {
    const next = folds.find(item => item.dataset.tool === name);
    if (!next) name = '';
    if (name === 'drawings' && (home() || focus === 'datum')) name = '';
    if (name && !toolName) coreScroll = $('#jm-core').scrollTop;
    const changed = name !== toolName;
    toolName = name;
    for (const item of folds) item.open = item.dataset.tool === toolName;
    if (toolName) stopTour();
    syncPanel();
    if (toolName) {
      next.querySelector('.jm-tool-body').scrollTop = 0;
      if (changed) animateElement(next, [{opacity:0,transform:'translateX(14px)'},{opacity:1,transform:'translateX(0)'}]);
    } else if (changed && !home()) {
      $('#jm-core').scrollTop = coreScroll;
      animateElement($('#jm-core'), [{opacity:.4},{opacity:1}], 180);
    }
    if (changed && userAction) {
      const focusTarget = toolName ? next.querySelector('summary') :
        (lastTrigger?.isConnected && lastTrigger.getClientRects().length ? lastTrigger : (home() ? $('#jm-more') : $('#jm-core')));
      focusTarget?.focus({preventScroll:true});
      if (narrow.matches) {
        const anchor = toolName || !home() ? inspector : $('.jm-view');
        anchor.scrollIntoView({block:'start', behavior:reduceMotion ? 'instant' : 'smooth'});
      }
    }
    drawSoon();
  }
  for (const fold of folds) {
    const summary = fold.querySelector('summary');
    summary.addEventListener('click', event => {
      event.preventDefault();
      if (!toolName) lastTrigger = summary;
      showTool(fold.open ? '' : fold.dataset.tool, true);
    });
    // Also handle native disclosure changes from accessibility tools.
    fold.addEventListener('toggle', () => {
      if (!ready) return;
      if (fold.open && toolName !== fold.dataset.tool) showTool(fold.dataset.tool);
      if (!fold.open && toolName === fold.dataset.tool) showTool('');
    });
  }
  function updateChartVisibility() {
    const eligible = isBore() || rotary();
    const display = eligible && $('#jm-trace').checked;
    $('#jm-trace').closest('label').hidden = !eligible;
    $('#jm-plot-area').hidden = !display;
    $('#jm-plot-box').hidden = !rotary();
    $('#jm-slice-box').hidden = !isBore();
    $('#jm-legend').hidden = home() || focus === 'datum' || !zone;
    $('#jm-gesture').hidden = !home();
    $('.datum-key').hidden = focus !== 'datum';
    drawSoon();
  }
  function enterTopic() {
    const datum = focus === 'datum';
    $('#jm-topic').value = targetKey;
    $('#jm-home').classList.toggle('current', home());
    $('#jm-datums').classList.toggle('current', datum);
    $('#jm-iso').classList.toggle('current', principle >= 0);
    for (const control of $$('#jm-clauses button')) {
      control.classList.toggle('current', control.dataset.go === targetKey);
    }
    for (const chip of $$('#jm-symbols button')) {
      chip.setAttribute('aria-pressed', String(chip.dataset.go === lesson));
    }
    $('#jm-pack').closest('label').hidden = !home();
    $('#jm-pack').checked = battery;
    $('#jm-ghost').disabled = home();
    $('#jm-ghost').closest('label').hidden = home();
    $('#jm-spread').closest('label').hidden = true;
    $('.assembly-data').hidden = !home();
    $('#jm-zone').disabled = home() || datum;
    $('#jm-zone').closest('label').hidden = home() || datum;
    $('#jm-zone').checked = zone;
    $('#jm-labels').checked = labels;
    $('#jm-explode').checked = exploded;
    $('#jm-pause').hidden = !(home() || rotary());
    syncMotionButton();
    updateChartVisibility();
    if (tour) $('#jm-tour-step').textContent = home() ? 'Tour · 14 inspections' : `${String(order.indexOf(lesson) + 1).padStart(2, '0')} / 14`;
    if (home() || datum) {
      $('#jm-notes').replaceChildren();
      cframe = null;
    }
    if (home()) {
      renderIntro();
      updateAssemblyControls();
    } else if (datum) {
      datumStep = 0;
      $('#jm-subject').textContent = 'ISO 5459 · Datums';
      $('#jm-part').textContent = 'Front-right arm';
      $('#jm-note').textContent = 'Datum features';
      $('#jm-specimen').textContent = 'ISO 1101';
      loadExample('pos', '0.10', true, preset.pos[2], false);
      renderSetup();
    } else {
      const t = typeById[lesson];
      const role = PRINCIPLES[principle];
      $('#jm-subject').textContent = role ? `ISO 8015 · ${role.n}` : `ISO 1101 · ${groupName(t)}`;
      $('#jm-part').textContent = station[lesson].feature;
      $('#jm-note').textContent = (isBore() ? 'Axis offsets ×10' : rotary() ? 'Radial deviations ×14' : 'Deviations enlarged') + ' · simulation';
      renderLesson();
    }
    updateRanges();
    $('#jm-announce').textContent = home() ? 'Assembly overview' : datum ? 'Datum setup' :
      `${PRINCIPLES[principle]?.name || typeById[lesson].name} · ${station[lesson].feature}`;
  }
  function choose(key, immediate = false, tool = '') {
    if (!ready) return;
    const previous = lesson;
    const wasHome = home();
    const index = PRINCIPLES.findIndex(value => 'p' + value.n === key);
    const next = index >= 0 ? cases8015[index].type : Object.hasOwn(views, key) ? key : 'home';
    if (wasHome && next !== 'home') rememberHome();
    principle = index;
    focus = lesson = next;
    targetKey = principle >= 0 ? key : focus;
    const pairedView = isPair(previous, lesson);
    const keepView = !immediate && !home() && (lesson === previous || pairedView);
    let desired = null;
    if (home()) {
      if (!wasHome) desired = restoreHome();
      if (!desired) {
        idleTime = 0;
        idleEnabled = true;
        phase = 0;
      }
    } else if (!keepView) {
      phase = 0;
    }
    if (isBore() && !['pos', 'recht', 'datum'].includes(previous)) {
      simulation.e = lesson === 'pos' ? .060 : 0;
      simulation.delta = lesson === 'pos' ? 0 : .04;
    }
    if (rotary() && !['lauf','gesamt'].includes(previous)) {
      simulation.ecc = .020;
      simulation.slope = .012;
    }
    if (!home() && focus !== 'datum') {
      simulation.t = preset[lesson][0];
      if (!keepView) simulation.f = exampleErrors[lesson] ?? 0;
    }
    flightSeconds = 0;
    coreScroll = 0;
    lastTrigger = null;
    hideMenu();
    clearPreview();
    enterTopic();
    showTool(tool);
    $('#jm-core').scrollTop = 0;
    if (!keepView) flyTo(focus, immediate, desired);
    if (!immediate && (!keepView || pairedView)) reveal(flight ? 465 : 0);
    else {
      revealStart = null;
      revealAmount = 1;
      drawSoon();
    }
  }
  function navigate(key, automatic = false) {
    if (!automatic) stopTour();
    const same = key === targetKey;
    const compare = isPair(lesson, key);
    const keyboard = document.activeElement?.matches(':focus-visible');
    if (same && !automatic) {
      hideMenu();
      showTool('');
    } else choose(key);
    if (keyboard && (document.activeElement === document.body || !document.activeElement?.getClientRects().length)) {
      const target = compare ? $('#jm-both') : home() ? $('#jm-home') : $('#jm-core');
      target?.focus({preventScroll:true});
    }
    if (!automatic && !compare) {
      const box = stage.getBoundingClientRect();
      if (box.bottom < Math.min(275, innerHeight * .46) || box.top < -45) {
        if (closeUp) container.scrollTop = 0;
        else container.scrollIntoView({block:'start', behavior:reduceMotion ? 'instant' : 'smooth'});
      }
    }
  }
  function advance(direction,automatic=false) {
    const topics = principle >= 0 ? PRINCIPLES.map(p => 'p' + p.n) :
      automatic ? ['home', ...order] : ['home', 'datum', ...TYPES.map(t => t.id)];
    const i=topics.indexOf(targetKey);
    const next=topics[(i+direction+topics.length)%topics.length];
    if (automatic&&next==='home') stopTour();
    navigate(next,automatic);
  }
  function stopTour() {
    tour=false;
    $('#jm-tour span').textContent = 'Start tour';
    $('#jm-tour-step').hidden = true;
    $('#jm-tour').setAttribute('aria-pressed','false');
    $('#jm-progress').style.width='0';
  }
  function toggleTour() {
    if (tour) {
      stopTour();
      return;
    }
    tour=true;
    assemblyMemory = null;
    idleEnabled = true;
    lastTime=0;
    separation=0;
    playing=true;
    exploded=true;
    labels=true;
    zone=true;
    $('#jm-explode').checked=true;
    $('#jm-labels').checked=true;
    $('#jm-zone').checked=true;
    $('#jm-tour span').textContent = 'Stop tour';
    $('#jm-tour-step').hidden = false;
    $('#jm-tour').setAttribute('aria-pressed','true');
    navigate('home',true);
    container.scrollTop = 0;
  }
  function resizeCanvas(width,height,ratio) {
    const w=Math.round(width*ratio),h=Math.round(height*ratio);
    if (glass.width!==w || glass.height!==h) {
      glass.width=w;
      glass.height=h;
    }
    const cap=gpu ? ratio : Math.min(1,850/width);
    const planeWidth=Math.round(width*cap),planeHeight=Math.round(height*cap);
    if (canvas.width!==planeWidth || canvas.height!==planeHeight) {
      canvas.width=planeWidth;
      canvas.height=planeHeight;
    }
    pen.setTransform(ratio,0,0,ratio,0,0);
  }
  // The progress bar can advance on its own. A stationary inspection should not
  // redraw nearly half a million triangles every frame just to keep the clock going.
  let dirty = true;
  function scheduleFrame() {
    if (ready && !document.hidden && !request) request = requestAnimationFrame(draw);
  }
  function drawSoon() {
    dirty = true;
    scheduleFrame();
  }
  function draw(now) {
    request = 0;
    if (!ready || document.hidden) return;
    const width = stage.clientWidth, height = stage.clientHeight;
    if (!width || !height) return;
    const dt = lastTime ? Math.max(0, (now - lastTime) * .001) : 0;
    lastTime = now;
    if (tour) {
      const seconds = home() ? 3.4 : 8.2;
      flightSeconds += Math.min(1, dt);
      $('#jm-progress').style.width = clamp(flightSeconds / seconds, 0, 1) * 100 + '%';
      if (flightSeconds >= seconds) advance(1, true);
    }
    const animate = playing && (home() || rotary());
    if (animate && !flight) {
      phase += Math.min(.15, dt) * (home() ? 1.35 : 1.47);
      if (home() && idleEnabled && !separation && !reduceMotion) idleTime += Math.min(.10, dt);
    }
    const revealing = revealStart !== null;
    const continuous = animate || flight || tour || revealing;
    if (continuous) scheduleFrame();
    if (!dirty && !animate && !flight && !revealing) return;
    if (!dirty && continuous && now - lastPaint < (gpu ? 15 : 48)) return;
    if (revealing) {
      revealAmount = ease(clamp((now - revealStart) / 410, 0, 1));
      if (revealAmount >= 1) revealStart = null;
    }
    dirty = false;
    lastPaint=now;
    applyFlight(now);
    const ratio=Math.min(2,window.devicePixelRatio || 1);
    resizeCanvas(width,height,ratio);
    axis = viewAxes(liveCamera(), width, height);
    jobs=modelJobs();
    renderer(axis,jobs);
    hitZones=[];
    pen.clearRect(0,0,width,height);
    pen.save();
    pen.lineJoin='round';
    pen.lineCap='round';
    pen.globalAlpha = hudAlpha * (.06 + .94 * revealAmount);
    if (home()) {
      if (labels && separation) splitGuides();
      if (labels) mapLabels();
    } else if (hudAlpha>0) teachingView();
    pen.restore();
    if (rotary() && !$('#jm-plot-area').hidden) drawRunoutChart(simulation);
    if (container.dataset.scene !== targetKey) container.dataset.scene = targetKey;
    const inFlight = String(Boolean(flight));
    if (container.dataset.inFlight !== inFlight) container.dataset.inFlight = inFlight;
  }
  function boot() {
    try {
      model=window.JM35CAD;
      if (!model || model.format!==1 || model.links.length!==60) throw Error('Invalid JM3.5 data.');
      parts=Object.fromEntries(Object.entries(model.parts).map(([key,group])=>[key,group.map(prepare)]));
      links=Object.fromEntries(model.links.map(item=>[item.name,{...item,loc:item.location}]));
      const meshes=Object.values(parts).flat();
      renderer=makeGPU(canvas,meshes);
      gpu=!!renderer;
      if (!renderer) renderer=softwareView(canvas);
      container.dataset.engine=gpu?'WebGL':'Software';
      loading=false;
      ready=true;
      $('#jm-status').hidden=true;
      for (const item of $$('[data-ready]')) item.disabled=false;
      choose(targetKey, true, requestedTool);
      requestedTool = '';
    } catch (problem) {
      $('#jm-status').textContent='Could not initialise the 3D view. '+problem.message;
    }
  }
  function load() {
    // The archive is embedded in this HTML; no fetch, HTTP server or CDN.
    loading = true;
    boot();
  }
  const pointers=new Map();
  let dragging=false, startCursor=null;
  function hitDatum(point) {
    const arm = poses.ArmFR;
    const top = local => axis.project(transform(arm, [...local, 4]));
    const origin = top([0, 0]);
    const u = sub(top([1, 0]), origin), v = sub(top([0, 1]), origin);
    const det = u[0] * v[1] - u[1] * v[0];
    if (Math.abs(det) < .001) return -1;
    const dx = point[0] - origin[0], dy = point[1] - origin[1];
    const x = (v[1] * dx - v[0] * dy) / det;
    const y = (u[0] * dy - u[1] * dx) / det;
    // Permit a small target margin for touch input on both circular features.
    for (const [cx, cy, diameter] of model.features.pattern) {
      const isDatum = cx === 0 || cx === -53;
      const margin = isDatum ? Math.min(1.4, 5 / axis.pixels) : 0;
      if (Math.hypot(cx - x, cy - y) <= diameter / 2 + margin) {
        return isDatum ? (cx === 0 ? 1 : 2) : -1;
      }
    }
    let inside = false;
    const boundary = model.features.arm;
    for (let i = 1; i < boundary.length; i++) {
      const [xa, ya] = boundary[i-1], [xb, yb] = boundary[i];
      if ((ya > y) !== (yb > y) && x < xa + (xb - xa) * (y - ya) / (yb - ya)) {
        inside = !inside;
      }
    }
    return inside ? 0 : -1;
  }
  function pick(p) {
    if (flight || !ready || !axis) return;
    const hit=hitZones.find(item=>p[0]>=item.x&&p[0]<=item.x+item.w&&p[1]>=item.y&&p[1]<=item.y+item.h);
    if (hit) {
      if (hit.id.startsWith('@')) tryDatum(Number(hit.id.slice(1)));
      else navigate(hit.id);
      return;
    }
    if (focus === 'datum') {
      const index = hitDatum(p);
      if (index >= 0) tryDatum(index);
      else $('#jm-hint').textContent = 'Pick the top face, the central relief bore or the inboard fixing hole.';
      return;
    }
    if (!home()) return;
    const z=[-Infinity];
    let id=null;
    for (const job of jobs) {
      const initial=z[0];
      rasterize(job,axis,1,1,z,null,null,p);
      if (z[0]>initial) id=groupByPart[links[job.name].definition];
    }
    if (id) navigate(id);
  }
  const coords=event=>{
    const box=glass.getBoundingClientRect();
    return [event.clientX-box.left,event.clientY-box.top];
  };
  function interrupt() {
    if (tour) stopTour();
    if (flight) flyTo(focus, true, flight.next);
    if (home() && idleEnabled) {
      camera = copyCamera(liveCamera());
      idleEnabled = false;
    }
  }
  function adjustZoom(k) {
    if (!camera) return;
    interrupt();
    camera.zoom=clamp(camera.zoom*k,.15,6);
    drawSoon();
  }
  glass.addEventListener('pointerdown',event=>{
    if (!ready || !axis) return;
    const p=coords(event);
    glass.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId,p);
    startCursor=p;
    dragging=pointers.size>1;
  });
  glass.addEventListener('pointermove',event=>{
    const p=coords(event), old=pointers.get(event.pointerId);
    if (!old) {
      const over = hitZones.find(item => p[0] >= item.x && p[0] <= item.x + item.w && p[1] >= item.y && p[1] <= item.y + item.h);
      let near = over;
      if (!near && home() && !flight) {
        let bestDist = 42;
        for (const item of hitZones) {
          if (item.cx === undefined) continue;
          const dist = Math.hypot(p[0] - item.cx, p[1] - item.cy);
          if (dist < bestDist) { bestDist = dist; near = item; }
        }
      }
      const next = home() && !flight ? (near?.id || '') : '';
      if (next !== pinKey) {
        pinKey = next;
        drawSoon();
      }
      glass.style.cursor = over ? 'pointer' : 'grab';
      return;
    }
    if (Math.hypot(p[0]-startCursor[0],p[1]-startCursor[1])>3) dragging=true;
    if (!dragging) return;
    clearPreview();
    interrupt();
    glass.style.cursor='grabbing';
    const dx=p[0]-old[0],dy=p[1]-old[1];
    if (pointers.size>1) {
      const other=[...pointers.entries()].find(([id])=>id!==event.pointerId)[1];
      const distance=v=>Math.max(4,Math.hypot(other[0]-v[0],other[1]-v[1]));
      adjustZoom(distance(old)/distance(p));
    } else if ((event.buttons&2)||event.shiftKey) {
      camera.at=add(camera.at,sub(mul(axis.up,dy/axis.pixels),mul(axis.right,dx/axis.pixels)));
    } else {
      camera.az-=dx*.35;
      camera.el=clamp(camera.el+dy*.35,-88,88);
    }
    pointers.set(event.pointerId,p);
    drawSoon();
  });
  function release(event) {
    if (!pointers.has(event.pointerId)) return;
    if (!dragging && event.type==='pointerup' && event.button===0) pick(coords(event));
    pointers.delete(event.pointerId);
    glass.style.cursor='grab';
  }
  glass.addEventListener('pointerup',release);
  glass.addEventListener('pointercancel',release);
  glass.addEventListener('contextmenu',event=>event.preventDefault());
  glass.addEventListener('wheel',event=>{
    if (!ready || event.ctrlKey) return;
    event.preventDefault();
    adjustZoom(Math.exp(clamp(event.deltaY*.0014,-.34,.34)));
  },{passive:false});
  glass.addEventListener('keydown',event=>{
    if (!ready) return;
    if (event.key==='Home') fitView();
    else if (event.key==='+'||event.key==='=') adjustZoom(.8);
    else if (event.key==='-') adjustZoom(1.25);
    else if (event.key.startsWith('Arrow')) {
      interrupt();
      camera.az+=event.key==='ArrowLeft'?-7:event.key==='ArrowRight'?7:0;
      camera.el=clamp(camera.el+(event.key==='ArrowUp'?5:event.key==='ArrowDown'?-5:0),-88,88);
      drawSoon();
    } else return;
    event.preventDefault();
  });
  function fitView() {
    stopTour();
    if (home()) {
      idleEnabled = true;
      idleTime = 0;
    }
    flyTo(focus);
  }
  function fullView(on) {
    closeUp = on;
    container.classList.toggle('jm-expanded', on);
    document.body.classList.toggle('jm-no-scroll', on);
    const button = $('#jm-wide');
    button.title = on ? 'Exit focus' : 'Focus mode';
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', String(on));
    document.querySelector('footer').inert = on;
    if (on) container.scrollTop = 0;
    hideMenu();
    clearPreview();
    drawSoon();
  }
  container.addEventListener('click', event => {
    const b = event.target.closest('button');
    if (!ready || !b) return;
    const data = b.dataset;
    if (data.menu) showMenu(b);
    else if (data.go) navigate(data.go);
    else if (data.open) {
      lastTrigger = $('#jm-more');
      hideMenu();
      showTool(data.open, true);
    } else if (data.step) tryDatum(Number(data.step));
    else if (data.figure) {
      selectDrawing(data.figure);
      animateElement($('#jm-fig-' + data.figure), [{opacity:.2}, {opacity:1}], 155);
    } else if (data.pair) {
      stopTour();
      [simulation.e, simulation.delta] = data.pair.split(',').map(Number);
      refreshValues();
    } else if (data.action === 'restart') {
      datumStep = 0;
      renderSetup();
      drawSoon();
    } else if (b.id === 'jm-pause') {
      playing = !playing;
      syncMotionButton();
      if (!playing) stopTour();
      drawSoon();
    } else if (b.id === 'jm-tour') toggleTour();
    else if (b.id === 'jm-next') advance(1);
    else if (b.id === 'jm-prev') advance(-1);
    else if (b.id === 'jm-reset') fitView();
    else if (b.id === 'jm-in') adjustZoom(.8);
    else if (b.id === 'jm-out') adjustZoom(1.25);
    else if (b.id === 'jm-wide') fullView(!closeUp);
    else if (b.id === 'jm-names') toggleNames(!persistentNames);
  });
  container.addEventListener('input', event => {
    const node = event.target;
    if (node.type === 'range') rangeFill(node);
    if (node.dataset.input) {
      stopTour();
      simulation[node.dataset.input] = Number(node.value);
      refreshValues();
    } else if (node.id === 'jm-spread') {
      if (ready && home()) changeSeparation(Number(node.value) / 100, false);
    } else if (node.id === 'jm-ghost') {
      context = Number(node.value) / 100;
      $('#jm-ghost-val').textContent = node.value + '%';
      if (!ready || home()) return;
      interrupt();
      for (const link of Object.values(links)) poses[link.name].alpha = chooseAlpha(link, focus);
      drawSoon();
    }
  });
  container.addEventListener('change', event => {
    const node = event.target;
    if (node.id === 'jm-topic') {
      hideMenu();
      navigate(node.value);
    } else if (node.id === 'jm-pack') {
      stopTour();
      battery = node.checked;
      // Reframe only if the extra exploded pack changes the height of the assembly.
      flyTo(focus, false, separation ? null : copyCamera(camera));
    } else if (node.id === 'jm-zone') {
      zone = node.checked;
      updateChartVisibility();
      reveal();
    } else if (node.id === 'jm-labels') {
      labels = node.checked;
      clearPreview();
      drawSoon();
    } else if (node.id === 'jm-trace') updateChartVisibility();
    else if (node.id === 'jm-reduce') setMotionPreference(node.checked);
    else if (node.id === 'jm-explode') {
      if (home()) changeSeparation(node.checked ? previousSpread : 0, true);
      else {
        stopTour();
        exploded = node.checked;
        // Move the surroundings without resetting a manual orbit or zoom.
        const was = camera;
        const next = planView(focus);
        const previousTarget = views[focus][0];
        const previousCentre = transform(poses[previousTarget], views[focus][1]);
        next.at = add(next.at, sub(was.at, previousCentre));
        next.az = was.az;
        next.el = was.el;
        next.zoom = was.zoom;
        flyTo(focus, false, next);
      }
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (menuOpener) hideMenu(true);
    else if (!tooltip.hidden) clearPreview();
    else if (toolName) showTool('', true);
    else if (closeUp) fullView(false);
  });
  document.addEventListener('visibilitychange', () => {
    lastTime = 0;
    drawSoon();
  });
  window.addEventListener('resize', drawSoon);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(drawSoon).observe(stage);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    ready = false;
    requestedTool = toolName;
    $('#jm-status').textContent = 'Restoring the 3D view…';
    $('#jm-status').hidden = false;
  });
  canvas.addEventListener('webglcontextrestored', boot);
  renderIndex();
  $('#jm-reduce').checked = reduceMotion;
  container.classList.toggle('reduce-motion', reduceMotion);
  motionQuery.addEventListener?.('change', event => setMotionPreference(event.matches));
  return function openLab(topic, tool = '') {
    lastTime = 0;
    stopTour();
    if (!ready) {
      targetKey = topic;
      requestedTool = tool;
      if (!loading) load();
      return;
    }
    if (targetKey === topic) showTool(tool);
    else choose(topic, false, tool);
  };
}


// ===== Notation and envelope instruments =====




const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = v => v.toFixed(2);

// This editor is a scratchpad: a draft never replaces a 3D lesson's specification.
const datumFields = $$('.jm-datums input');
$('#b-type').innerHTML = GROUPS.map(group => {
  const entries = TYPES.filter(t => t.group === group.id);
  return `<optgroup label="${group.name}">${entries.map(t => `<option value="${t.id}">${t.name}</option>`).join('')}</optgroup>`;
}).join('');
let sourceFrame;
function editFrame({ type, value, diameter, datums }) {
  $('#b-type').value = type;
  $('#b-val').value = value;
  $('#b-dia').checked = diameter;
  $('#b-mmr').checked = false;
  datumFields.forEach((input, index) => { input.value = datums[index] || ''; });
  builder();
}
function loadExample(type, value, diameter, datums, onModel) {
  if (sourceFrame?.type === type && sourceFrame.onModel === onModel) return;
  sourceFrame = { type, value, diameter, datums, onModel };
  $('#b-source').textContent = onModel
    ? 'Edit a copy of the highlighted frame. The 3D check keeps its original limit.'
    : 'Edit the example or load a sample. This checks the notation, not the assembly.';
  $('#b-restore').textContent = onModel ? 'Use model frame' : 'Reset frame';
  editFrame(sourceFrame);
}
function builder() {
  const t = typeById[$('#b-type').value];
  const dia = $('#b-dia').checked;
  const mmr = $('#b-mmr').checked;
  const raw = $('#b-val').value.trim().replace(',', '.');
  const validLimit = /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw);
  const value = validLimit ? raw.replace(/^\./, '0.') : '?';
  const cells = datumFields.map(field => field.value.trim().toUpperCase());
  const datums = cells.filter(Boolean);
  const issues = checkFrame({ type: t.id, dia, mmr, datums });
  if (!validLimit) issues.push({ level: 'bad', text: 'Enter a non-negative decimal limit in mm.' });
  if (cells.some((cell, i) => cell && i && !cells[i - 1])) {
    issues.push({ level: 'bad', text: 'Fill datum compartments from left to right, without gaps.' });
  }
  const validDatum = d => /^[A-Z](?:-?[A-Z])?$/.test(d);
  if (datums.some(d => !validDatum(d))) {
    issues.push({ level: 'bad', text: 'Use a datum letter or a common datum such as A-B.' });
  }
  if (datums.some(d => /^([A-Z])-\1$/.test(d))) {
    issues.push({ level: 'bad', text: 'A common datum needs two different identifiers.' });
  }
  // Only pass validated values into the SVG string builder.
  const displayCells = cells.map(d => validDatum(d) ? d : '?');
  while (displayCells.length && !cells[displayCells.length - 1]) displayCells.pop();
  const result = frame(4, 4, {
    s: t.id, value, dia, mods: mmr ? ['Ⓜ'] : [], datums: displayCells
  }, 22);
  $('#b-svg').setAttribute('viewBox', `0 0 ${f1(result.w + 8)} 30`);
  $('#b-svg').setAttribute('aria-label', `${t.name}, ${dia ? 'diameter ' : ''}${value} mm${mmr ? ', maximum material' : ''}, ${displayCells.join(', ')}`);
  $('#b-svg').innerHTML = result.svg;
  const invalid = issues.some(i => i.level === 'bad');
  const visible = issues.filter(i => !invalid || i.level !== 'ok');
  $('#b-check').innerHTML = visible.map(i => `<li class="${i.level}">${esc(i.text)}</li>`).join('');
  const profile = t.groups && datums.length ? 'Profile with datum reference' : t.name;
  const reference = datums.length ? `relative to ${datums.join(' → ')}` : 'no datum reference';
  $('#b-read').innerHTML = invalid ? '' :
    `<p><b>${esc(profile)}</b> · ${dia ? 'Ø' : ''}${value} mm, ${esc(reference)}.</p>` +
    (mmr ? '<p>Ⓜ links the geometrical requirement to size. Available tolerance may increase as the feature departs from maximum material size (ISO 2692).</p>' : '');
}
$$('#jm-frame input, #b-type').forEach(control => control.addEventListener('input', builder));
$('#b-restore').addEventListener('click', () => editFrame(sourceFrame));
$('#b-examples').addEventListener('change', event => {
  const sample = event.target.value;
  if (!sample) return;
  const [type, value, flag, ...datums] = sample.split('|');
  editFrame({ type, value, diameter: flag === '1', datums });
  event.target.value = '';
});

// Independent size and envelope checks, for the separate symmetric shaft example.
function envelope() {
  const d = +$('#e-d').value;
  const f = +$('#e-f').value;
  const applyEnvelope = $('#e-E').checked;
  $('#e-d-out').textContent = num(d);
  $('#e-f-out').textContent = num(f);
  $('#e-d').setAttribute('aria-valuetext', num(d) + ' mm');
  $('#e-f').setAttribute('aria-valuetext', num(f) + ' mm');
  const { okSize, hull, okHull } = evaluateEnvelope(d, f, applyEnvelope);
  // The transverse deviations share one exaggerated scale, even at both slider limits.
  const k = 180, radius = 30 + (d - 20) * k / 2, bow = f * k, mid = 90;
  const curve = sign => {
    const y = mid + sign * radius;
    return `M30 ${f1(y)} Q120 ${f1(y - 2 * bow)} 210 ${f1(y)}`;
  };
  let drawing = path(curve(-1)) + path(curve(1)) + path(curve(0), 'center') +
    line(30, mid - radius, 30, mid + radius) + line(210, mid - radius, 210, mid + radius);
  if (applyEnvelope) {
    const centre = mid - bow / 2;
    const style = okHull ? 'zone' : 'warnline';
    drawing += line(20, centre - 30, 220, centre - 30, style) +
      line(20, centre + 30, 220, centre + 30, style) + text(120, 13, 'Envelope Ø20.00 mm', 'zonetxt');
  } else {
    drawing += text(120, 13, 'Local size only', 'zonetxt');
  }
  drawing += text(120, 141, `d = ${num(d)} mm   ·   f = ${num(f)} mm`, 'small');
  $('#e-svg').innerHTML = drawing;
  const verdict = (ok, label) => `<li class="${ok ? 'ok' : 'bad'}"><b>${ok ? 'PASS' : 'FAIL'}</b> · ${label}</li>`;
  $('#e-res').innerHTML = verdict(okSize, `Local size ${num(d)} mm ${okSize ? 'inside' : 'outside'} limits`) +
    (applyEnvelope ? verdict(okHull, `Enclosing Ø${num(hull)} ${okHull ? '≤' : '>'} 20.00 mm`)
      : '<li class="warn">Without Ⓔ, this size limit alone does not restrict the bow.</li>');
}
$$('#e-d, #e-f, #e-E').forEach(input => input.addEventListener('input', envelope));
envelope();

// Keep one viewer alive for the entire document, including legacy bookmarks.
const openLab = createJM35($('#tab-drone'), loadExample);
function fromHash() {
  const { topic, tool } = droneRoute(location.hash);
  openLab(topic, tool);
}
window.addEventListener('hashchange', fromHash);
fromHash();


})();
