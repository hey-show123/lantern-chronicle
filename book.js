/* Render the book only as its pose changes. All surfaces use the painted plates.
   x runs across a spread, y runs away from the reader, z points up from the paper.
   The spine is the origin. One page is one unit wide. */
(() => {
  "use strict";
  const pi = Math.PI;
  const { cos, sin, min, max } = Math;
  const mix = (a,b,t) => a+(b-a)*t;
  function ease(low, high, p) {
    const t = min(1, max(0, (p-low)/(high-low)));
    return t*t*(3-2*t);
  }
  const vertex = `
    attribute vec3 point;
    attribute vec2 uv;
    attribute vec3 light;
    uniform vec4 lens;  // sin and cos of the azimuth and elevation
    uniform vec4 frame; // x and y scale, world x origin and vertical framing
    varying vec2 coord;
    varying vec3 tint;
    void main() {
      float a = point.x - frame.z;
      float x = a*lens.y + point.y*lens.x;
      float y = point.y*lens.y - a*lens.x;
      float depth = 4.85 + y*lens.w - point.z*lens.z;
      vec2 xy = vec2(x, y*lens.z + point.z*lens.w)*frame.xy;
      gl_Position = vec4(xy.x, xy.y + frame.w*depth, 2.0*depth - 9.9, depth);
      coord = uv;
      tint = light;
    }`;
  const fragment = `
    precision mediump float;
    varying vec2 coord;
    varying vec3 tint;
    uniform sampler2D painting;
    uniform sampler2D verso;
    uniform float time;
    uniform int finish;
    void main() {
      // A turning leaf exposes its verso as it passes the vertical.
      vec2 face = (finish == 3 && gl_FrontFacing) ? vec2(1.0-coord.x,coord.y) : coord;
      vec4 pixel = texture2D(painting, face);
      if (finish == 5 && gl_FrontFacing) pixel = texture2D(verso, vec2(1.0-coord.x,coord.y));
      if (finish == 6) pixel.a *= tint.z;
      if (pixel.a < 0.22) discard;
      if (finish == 4) {
        gl_FragColor = vec4(.062,.04,.14,tint.y*pixel.a);
        return;
      }
      vec3 color = pixel.rgb * tint.x;
      if (finish == 0) {
        // Sweep specular reflections over the metallic tooling, not the leather.
        float foil = smoothstep(.1,.64, pixel.r - pixel.b*.45);
        float spot = abs(coord.x + (1.0-coord.y)*.58 - time);
        float shine = 1.0-smoothstep(.0,.21,spot);
        color += vec3(1.0,.83,.48)*foil*(.13+shine*.7);
      }
      if (finish == 2) {
        // The parchment at the fore-edge catches more light on raised fibres.
        float edge = .88+.053*sin(tint.z*94.)+.092*sin(tint.z*55.);
        color = mix(color,vec3(1.0,.914,.779)*tint.x,.86);
        color *= vec3(1.08,.93,.79)*edge;
      }
      gl_FragColor = vec4(color + tint.y * vec3(1.0,.61,.21), pixel.a);
    }`;

  function program(gl) {
    function compile(type,source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error("shader");
      return shader;
    }
    const result = gl.createProgram();
    for (const s of [compile(gl.VERTEX_SHADER,vertex), compile(gl.FRAGMENT_SHADER,fragment)]) {
      gl.attachShader(result,s);
      gl.deleteShader(s);
    }
    gl.linkProgram(result);
    if (!gl.getProgramParameter(result,gl.LINK_STATUS)) throw Error("link");
    return result;
  }

  // Reuse vertices and triangle storage even on rapid scrubs and phone rotations.
  function mesh(gl, shader) {
    const points = new Float32Array(8*16384);
    const faces = new Uint16Array(6*16384);
    const pos = gl.createBuffer();
    const triangles = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pos);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles);
    gl.bufferData(gl.ARRAY_BUFFER,points.byteLength,gl.DYNAMIC_DRAW);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,faces.byteLength,gl.DYNAMIC_DRAW);
    for (const [name,size,start] of [["point",3,0],["uv",2,3],["light",3,5]]) {
      const attr = gl.getAttribLocation(shader,name);
      gl.enableVertexAttribArray(attr);
      gl.vertexAttribPointer(attr,size,gl.FLOAT,false,32,start*4);
    }
    const finish = gl.getUniformLocation(shader,"finish");
    let p=0, f=0;
    function point(x,y,z,u,v,shade=1,glow=0,depth=0) {
      points[p++]=x; points[p++]=y; points[p++]=z;
      points[p++]=u; points[p++]=v;
      points[p++]=shade; points[p++]=glow; points[p++]=depth;
    }
    function grid(cols,rows,place) {
      for (let j=0; j<=rows; j++) {
        for (let i=0; i<=cols; i++) {
          const a=p/8;
          place(i/cols,j/rows);
          if (j===rows || i===cols) continue;
          const b=a+cols+1;
          faces[f++]=a; faces[f++]=a+1; faces[f++]=b;
          faces[f++]=b; faces[f++]=a+1; faces[f++]=b+1;
        }
      }
    }
    function draw(texture, mode=1) {
      if (f===0) return;
      gl.uniform1i(finish,mode);
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,points.subarray(0,p));
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,0,faces.subarray(0,f));
      gl.drawElements(gl.TRIANGLES,f,gl.UNSIGNED_SHORT,0);
      p=0; f=0;
    }
    return {point,grid,draw};
  }

  function texture(gl, image) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    for (const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) {
      gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE);
    }
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.generateMipmap(gl.TEXTURE_2D);
    const aniso=gl.getExtension("EXT_texture_filter_anisotropic");
    if (aniso) gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return texture;
  }
  function renderer(gl, plates, cast) {
    const shader = program(gl);
    gl.useProgram(shader);
    const {point,grid,draw}=mesh(gl,shader);
    const frame=gl.getUniformLocation(shader,"frame");
    const lens=gl.getUniformLocation(shader,"lens");
    const time=gl.getUniformLocation(shader,"time");
    gl.uniform1i(gl.getUniformLocation(shader,"verso"),1);
    const tex={};
    let camber=0;
    for (const [key,image] of Object.entries(plates)) tex[key]=texture(gl,image);
    function back(name) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D,tex[name]);
      gl.activeTexture(gl.TEXTURE0);
    }
    back("pages");
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0,0,0,0);

    // The block of bound pages on each side turns rigidly with its board.
    function block(angle,side) {
      const c=cos(angle), s=sin(angle);
      const far=1.031, half=.697;
      const low=.103, high=.142;
      const place=(x,y,z,u,v,shade,hot=0,grain=0)=>{
        point(c*x-s*side*z,y,s*x+c*side*z,u,v,shade,hot,grain);
      };
      grid(2,2,(u,v) => place(mix(-.031,far,u),(.5-v)*2*half,high,u,v,.92));
      grid(1,1,(u,v) => place(mix(-.031,far,u),(.5-v)*2*half,low,.015,u,.48));
      for (const a of [-1,1]) {
        grid(1,1,(u,v)=>place(mix(-.031,far,u),a*half,mix(low,high,v),u,.97+v*.03,.72));
        grid(1,1,(u,v)=>place(a>0?far:-.031,(.5-u)*2*half,mix(low,high,v),v*.04,u,.79));
      }
      draw(tex.binding,0);
      for (const a of [-1,1]) {
        grid(34,1,(u,v)=>{
          const z=mix(-.003-camber*sin(pi*u),low,v);
          place(u,a*.664,z,.42+u*.045,.44+v*.04,.88+.12*u,.015,v);
        });
      }
      grid(5,12,(u,v)=>{
        const z=mix(.001,low,v);
        place(1-.009*sin(pi*v),(.5-u)*1.328,z,.46+v*.006,.42+u*.062,.95,.04,v);
        });
      draw(tex.atlas,2);
    }
    // Integrate the local tangent along a bent leaf. This preserves arc length:
    // a half-turned page rises from the gutter without stretching the ink.
    function leaf(t,index,lit,shadow,bound=false,top=false) {
      const flex=bound?0:sin(t*pi);
      const settled=flex<.001;
      grid(34,settled?2:10,(u,v)=>{
        const bend=flex*(.96+.29*sin(t*pi+index*.31)+(top ? .48:.19)*(v-.5));
        const theta=t*pi+.46*bend+flex*(v-.5)*(top ? .36:.14);
        const tip=theta-u*bend;
        const x=settled?u*cos(theta):(sin(theta)-sin(tip))/bend;
        const z=settled?u*sin(theta):(cos(tip)-cos(theta))/bend;
        const edge=camber*sin(pi*u)*(1-flex)*(bound?t:1);
        const roll=flex*max(0,u-.7)*(v-.5)*.19;
        const slope=.83+.2*cos(tip*2)-.13*flex+.15*u*flex;
        const deep=.34*Math.exp(-21*u)+shadow*(.3*(1-u)+.16*Math.exp(-4*u));
        const scatter=lit*(.43*Math.exp(-5*u)+.05)+(top ? .11*flex*Math.pow(max(0,cos(tip)),6):0);
        const side=bound?-1:1;
        point(x,(.5-v)*1.327,z+edge+roll+(top ? .004:.002), .5+.5*u*side,v, slope-deep,scatter);
      });
    }

    // Upright pieces fold from separate physical creases. The foreground ship
    // and the hinged side of the quay pass in front of the distant lighthouse.
    function popup(plate,x,y,w,rise,yaw,light,foot,shadow=false) {
      if (rise<=0) return;
      const a=rise*pi*.5;
      const h=w*plate.height/plate.width;
      const angle=yaw*rise;
      grid(28,8,(u,v)=>{
        const across=(u-.5)*w;
        const up=(foot-v)*h;
        const depth=up*cos(a)*.5;
        const px=x+across*cos(angle)-depth*sin(angle);
        const py=y+across*sin(angle)+depth*cos(angle);
        const board=camber*sin(pi*Math.abs(px));
        if (shadow) {
          point(px-up*rise*.039,py-up*rise*.28,board+.005,u,v,0,(.36*v+.08)*rise);
        } else {
          const shade=.68+rise*.41-.15*v+.04*sin(5*u);
          point(px,py,.005+board*(1-up*.53)+up*sin(a),
            u,v,shade,.2*light*(1-rise)+.08*v*light,ease(0,.20,rise));
        }
      });
    }
    // The two sides of a page carry different paintings. While the vellum
    // travels, the old left page and the new right page stay underneath.
    function turnSheet(a,b,t,light) {
      const t0=ease(.225,.72,t), t1=ease(.285,.775,t);
      if (t0===0 || t1===1) {
        leaf(0,0,light,0); leaf(1,0,light,0,true);
        draw(tex[t0===0?a:b]);
        return;
      }
      const shadow=sin(t0*pi);
      leaf(1,0,light,.97*shadow*t0,true);
      draw(tex[a]);
      leaf(0,0,light,.93*shadow*(1-t0));
      draw(tex[b]);
      back(b);
      leaf(t1,1,light,.2*shadow,false,true);
      draw(tex.pages,5);
      back("pages");
      leaf(t0,2,light,.1*shadow,false,true);
      // Let the front leaf pick up the folio from the stack.
      gl.depthFunc(gl.LEQUAL);
      draw(tex[a],5);
      gl.depthFunc(gl.LESS);
    }
    function cutout(name,x,y,w,rise,yaw,light,foot,shadow) {
      if (!plates[name] || rise<=0) return;
      popup(plates[name],x,y,w,rise,yaw,light,foot,shadow);
      draw(tex[name],shadow?4:6);
    }
    const maps=["atlas","pages","atlas"];
    const beacons=[
      ["inlet", .015,.149,1.55,-.015,.932,.505,.14],
      ["corridor",-.03,.185,1.67,.048,.952,.425,.19],
      ["archive",.024,.16,1.57,-.062,.949,.613,.105]
    ];
    function world(index,high,mid,low,light,beyond,shadow) {
      const [name,x,y,w,yaw,foot]=beacons[index];
      cutout(name,x,y,w,high,yaw,light,foot,shadow);
      if (index===0) {
        cutout("quay",.669,-.115,.62,mid,-.54,light,.973,shadow);
        cutout("ship",-.514-.045*beyond,-.259,.486,low,.21,light,.952,shadow);
      } else if (index===1) {
        cutout("crane",-.604,-.117,.39,mid,.35,light,.971,shadow);
        cutout("fox",.444,-.295,.446,low,-.26,light,.967,shadow);
      } else {
        cutout("heron",.634,-.106,.448,mid,-.31,light,.962,shadow);
        cutout("raindrop",-.475,-.286,.389,low,.33,light,.967,shadow);
      }
    }
    return (p,look,aspect,scene)=>{
      const {from=0,to=0,t=0,entry=1}=scene || {};
      const index=t<.5?from:to;
      const turning=sin(pi*t);
      const arc=turning*turning;
      const hinge=(offset)=>t<.5?1-ease(.012+offset,.265+offset,t):ease(.665+offset,.918+offset,t);

      const lift=ease(.613,.896,p);
      const open=ease(.038,.45,p);
      const spread=ease(.01,.43,p);
      const read=ease(.25,.59,p);
      const beyond=ease(.78,1,p);
      const light=ease(.29,.56,p)*(1-.84*ease(.68,.91,p));
      camber=.037*ease(0,.42,p);
      const yaw=(cast ? .048:mix(-.265,.185,spread)-.27*lift+.074*beyond)+look*.077+sin(2*pi*t)*.089;
      const pitch=(cast ? .224:mix(1.17,.83,spread)-.46*lift-.08*beyond)+.41*arc;
      const sx=.5*(1-spread);
      const sy=(cast?-.557:.068-.205*sin(pi*min(1,p*1.78))-.28*lift-.074*beyond)+(cast ? .372:.112)*arc;
      const extent=mix(.85,.776,spread)-.19*sin(pi*spread)+.041*read+.152*lift+.15*beyond;
      const width=mix(1.14,2.19,spread)+.13*read+.14*beyond;
      const zoom=cast?min(.904,aspect*.832)*(1-.13*arc):
        min(extent,aspect*2.02/width,aspect*(.90-.136*spread+.057*lift+.02*beyond))*(1-.106*arc);
      const zscale=4.85*zoom;
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(lens,sin(yaw),cos(yaw),sin(pitch),cos(pitch));
      gl.uniform4f(frame,zscale/aspect,zscale,sx,sy);
      gl.uniform1f(time,-.18+5.6*p+look*.23);
      block(0,-1);
      block(pi*open,1);
      // Curved leather along the gutter.
      grid(14,1,(u,v)=>{
        const angle=(u*1.06-.56)*pi+open*pi*.51;
        const radius=.138-.096*open;
        point(-radius*cos(angle),(.5-v)*1.372,radius*sin(angle)-open*.103,
          .013+.021*u,v,.53+.25*sin(pi*u));
      });
      draw(tex.binding,0);
      const illumination=light+.32*arc;
      if (cast || p>=1) {
        const map=i=>cast?(i%2?"atlas":"pages"):maps[i];
        if (t>0 && t<1) turnSheet(map(from),map(to),t,illumination);
        else {
          leaf(0,0,illumination,0);
          leaf(1,0,illumination,0,true);
          draw(tex[map(index)]);
        }
      } else {
        leaf(0,0,light,sin(pi*read));
        leaf(open,0,light,1-read,true);
        draw(tex.atlas);
        // Independent leaves stagger and gather speed as they turn.
        for (let k=0;k<2;k++) {
          for (let i=k;i<10;i+=2) {
            const t=ease(.075+i*.031,.463+i*.017,p);
            if (t>0 && t<1) leaf(t,i,light*.6,0);
          }
          draw(k===0?tex.pages:tex.atlas,3);
        }
      }
      const rising=cast ? entry*hinge(.045):lift*hinge(.029);
      for (const shadow of [true,false]) {
        gl.depthMask(!shadow);
        if (cast) {
          const id=cast[index];
          cutout(id,0,-.088,id==="filo"?1.464:1.566,rising,-.036,illumination,.969,shadow);
        } else {
          world(index,rising,ease(.662,.929,p)*hinge(.012),ease(.725,.965,p)*hinge(-.01),
            illumination,beyond,shadow);
        }
      }
      if (cast) return [50,50];
      // Project the lantern, wind rose and brass clock through the same lens.
      const [key,px,py,w,angle,foot,u,v]=beacons[index];
      const up=(foot-v)*w*plates[key].height/plates[key].width;
      const depth=up*cos(rising*pi/2)*.5;
      const x=px-sx+(u-.5)*w*cos(angle*rising)-depth*sin(angle*rising);
      const y=py+(u-.5)*w*sin(angle*rising)+depth*cos(angle*rising);
      const z=.005+camber*sin(pi*Math.abs(x))*(1-up*.53)+up*sin(rising*pi/2);
      const plane=y*cos(yaw)-x*sin(yaw);
      const d=4.85+plane*cos(pitch)-z*sin(pitch);
      return [(1+(x*cos(yaw)+y*sin(yaw))*zscale/(aspect*d))*50,
        (1-sy-(plane*sin(pitch)+z*cos(pitch))*zscale/d)*50,rising];
    };
  }

  // A solid green studio backdrop is a matte, not part of the printed piece.
  // Resolve it once at load before compositing and mipmapping the paper edges.
  function isolate(image) {
    const c=document.createElement("canvas");
    c.width=image.width;
    c.height=image.height;
    const ctx=c.getContext("2d",{willReadFrequently:true});
    ctx.drawImage(image,0,0);
    const frame=ctx.getImageData(0,0,c.width,c.height);
    const rgba=frame.data;
    for (let i=0; i<rgba.length; i+=4) {
      const other=max(rgba[i],rgba[i+2]);
      const green=rgba[i+1]-other;
      if (green>14) {
        rgba[i+3]=255*(1-ease(20,175,green));
        rgba[i+1]=min(other+10,rgba[i+1]);
      }
    }
    ctx.putImageData(frame,0,0);
    return c;
  }
  // Decoding and WebGL setup are deferred until the scene approaches. A still
  // from this same scene remains in place if drawing or a texture is unavailable.
  window.createChronicleBook = async (canvas,asset,onLost,onReady,cast=null)=>{
    const labels=["binding","atlas","pages",...(cast ||
      ["inlet","quay","ship","archive","corridor","crane","fox","heron","raindrop"])];
    const gl=canvas.getContext("webgl2",{antialias:true,alpha:true,powerPreference:"low-power"});
    if (!gl) throw Error("unavailable");
    const plates={};
    await Promise.all(labels.map(async key=>{
      const image=new Image();
      image.decoding="async";
      image.src=asset((cast?.includes(key)?"img/cast/":"img/voyage/")+key+".webp");
      await image.decode();
      plates[key]=(key==="corridor" || key==="archive")?isolate(image):image;
    }));
    let render=renderer(gl,plates,cast);
    canvas.addEventListener("webglcontextlost",event=>{
      event.preventDefault();
      render=null;
      onLost("context");
    });
    canvas.addEventListener("webglcontextrestored",()=>{
      try {
        render=renderer(gl,plates,cast);
        onReady();
      } catch { onLost("restore"); }
    });
    return (progress,look,width,height,scene)=>{
      if (!render || !width || !height) return null;
      const ratio=min(devicePixelRatio || 1,2.5,Math.sqrt(1650000/(width*height)));
      const w=Math.round(width*ratio), h=Math.round(height*ratio);
      if (canvas.width!==w || canvas.height!==h) {
        canvas.width=w;
        canvas.height=h;
      }
      return render(progress,look,width/height,scene);
    };
  };
})();
