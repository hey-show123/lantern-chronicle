/* Small renderer for the weighted meshes and linear bone tracks authored in
   tools/build-rigs.mjs. No video decoder, third-party runtime or frame sheet. */
(() => {
  "use strict";
  const radians=Math.PI/180;
  function readTimeline(keys,time,field,initial=0) {
    if(!keys) return initial;
    const last=keys.length-1;
    const i=Math.min(last-1, Math.floor(time*last/keys[last].time));
    const a=keys[i],b=keys[i+1];
    return a[field]+(b[field]-a[field])*((time-a.time)/(b.time-a.time));
  }

  function skeleton({rig,atlas}) {
    const {width,height}=rig.skeleton;
    const animation=rig.animations.breeze;
    const bones=[], byName=new Map();
    let period=0;
    for(const {name,parent,x=0,y=0,rotation=0} of rig.bones) {
      const track=animation.bones[name]||{};
      const bone={base:byName.get(parent),x,y,rotation,track,a:1,b:0,c:0,d:1,tx:0,ty:0};
      bones.push(bone);
      byName.set(name,bone);
      if(track.rotate)period=track.rotate[track.rotate.length-1].time;
    }
    const tint=animation.slots;
    const attachments=rig.skins[0].attachments, indices=[];
    let size=0;
    const slots=rig.slots.map(({name,attachment})=>{
      const {vertices,uvs,triangles}=attachments[name][attachment];
      const offset=size;
      const ref=atlas.regions[name];
      for(const i of triangles)indices.push(size+i);
      size+=uvs.length/2;
      return {name,vertices,uvs,offset,ref,alpha:tint[name]?.alpha,opacity:1};
    });
    const data=new Float32Array(size*5);
    for(const {offset,uvs,ref} of slots) {
      for(let i=0;i<uvs.length;i+=2) {
        const k=(offset+i/2)*5;
        data[k+2]=ref?(ref[0]+uvs[i]*ref[2])/atlas.width:uvs[i];
        data[k+3]=ref?(ref[1]+uvs[i+1]*ref[3])/atlas.height:uvs[i+1];
      }
    }
    function pose(seconds,strength) {
      const time=seconds%period;
      for(const bone of bones) {
        const {base,track}=bone;
        if(!base)continue;
        const x=bone.x+strength*readTimeline(track.translate,time,"x");
        const y=bone.y+strength*readTimeline(track.translate,time,"y");
        const r=(bone.rotation+strength*readTimeline(track.rotate,time,"value"))*radians;
        const sx=1+strength*(readTimeline(track.scale,time,"x",1)-1);
        const sy=1+strength*(readTimeline(track.scale,time,"y",1)-1);
        const co=Math.cos(r),si=Math.sin(r);
        bone.tx=base.tx+base.a*x+base.c*y;
        bone.ty=base.ty+base.b*x+base.d*y;
        bone.a=(base.a*co+base.c*si)*sx;
        bone.b=(base.b*co+base.d*si)*sx;
        bone.c=(base.c*co-base.a*si)*sy;
        bone.d=(base.d*co-base.b*si)*sy;
      }
      for(const slot of slots) {
        const {vertices,offset,alpha}=slot;
        const opacity=slot.opacity*(alpha?strength*readTimeline(alpha,time,"value"):1);
        let p=0,k=offset*5;
        while(p<vertices.length) {
          let x=0,y=0,count=vertices[p++];
          while(count-->0) {
            const bone=bones[vertices[p++]],lx=vertices[p++],ly=vertices[p++],weight=vertices[p++];
            x+=(bone.tx+bone.a*lx+bone.c*ly)*weight;
            y+=(bone.ty+bone.b*lx+bone.d*ly)*weight;
          }
          data[k]=2*x/width-1;
          data[k+1]=2*y/height-1;
          data[k+4]=opacity;
          k+=5;
        }
      }
    }
    return {width,height,pose,indices:new Uint16Array(indices),data,period,bones,slots};
  }

  function renderer(gl,record,plate,bank) {
    const rig=skeleton(record);
    if((plate.naturalWidth||plate.width)!==rig.width || (plate.naturalHeight||plate.height)!==rig.height ||
       (bank.naturalWidth||bank.width)!==record.atlas.width || (bank.naturalHeight||bank.height)!==record.atlas.height)
      throw Error("inconsistent textures");
    const program=gl.createProgram();
    function shader(type,source) {
      const part=gl.createShader(type);
      gl.shaderSource(part,"#version 300 es\n"+source);
      gl.compileShader(part);
      if(!gl.getShaderParameter(part,gl.COMPILE_STATUS))throw Error("shader");
      gl.attachShader(program,part);
      gl.deleteShader(part);
    }
    shader(gl.VERTEX_SHADER,`
      layout(location=0) in vec2 pos;
      layout(location=1) in vec3 tex;
      out vec3 atlas;
      void main(){ gl_Position=vec4(pos,0.,1.); atlas=tex; }`);
    shader(gl.FRAGMENT_SHADER,`
      precision highp float;
      in vec3 atlas;
      uniform sampler2D painting;
      out vec4 color;
      void main(){ color=texture(painting,atlas.xy)*atlas.z; }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error("shader link");
    gl.useProgram(program);
    const buffer=gl.createBuffer(),index=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,rig.data.byteLength,gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,rig.indices,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,2,gl.FLOAT,false,20,0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1,3,gl.FLOAT,false,20,8);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    const textures=[plate,bank].map(image=>{
      const tex=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      return tex;
    });
    if(gl.getError()!==gl.NO_ERROR)throw Error("texture");
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    // Limit fill cost to the native art even on very high density displays.
    const scale=Math.min(1,(gl.canvas.parentElement.clientWidth||rig.width)*devicePixelRatio/rig.width);
    gl.canvas.width=Math.ceil(rig.width*scale);
    gl.canvas.height=Math.ceil(rig.height*scale);
    gl.viewport(0,0,gl.canvas.width,gl.canvas.height);
    return {
      rig,
      paint(time,strength=1) {
        rig.pose(time,strength);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,rig.data);
        gl.disable(gl.BLEND);
        gl.bindTexture(gl.TEXTURE_2D,textures[0]);
        gl.drawElements(gl.TRIANGLES,6,gl.UNSIGNED_SHORT,0);
        gl.enable(gl.BLEND);
        gl.bindTexture(gl.TEXTURE_2D,textures[1]);
        gl.drawElements(gl.TRIANGLES,rig.indices.length-6,gl.UNSIGNED_SHORT,12);
      },
      release() {
        for(const tex of textures) gl.deleteTexture(tex);
        gl.deleteBuffer(buffer);
        gl.deleteBuffer(index);
        gl.deleteProgram(program);
      }
    };
  }

  function mount(picture,art,asset,onError) {
    const canvas=document.createElement("canvas");
    canvas.dataset.art=art;
    canvas.className="cover-rig";
    canvas.setAttribute("aria-hidden","true");
    const abort=new AbortController();
    const {signal}=abort;
    const gl=canvas.getContext("webgl2",{antialias:false,alpha:false,depth:false,powerPreference:"low-power"});
    let draw,request=0,previous=0,elapsed=0,active=false;
    function render(now) {
      if(!active||signal.aborted)return;
      request=requestAnimationFrame(render);
      // Do not spend battery drawing repeated frames on high-refresh screens.
      if(previous&&now-previous<1000/36-1)return;
      elapsed+=previous?Math.min(now-previous,80):0;
      previous=now;
      const t=Math.min(1,elapsed/850);
      draw.paint(elapsed/1000,t*t*(3-2*t));
      canvas.classList.add("visible");
    }
    function pause() {
      active=false;
      cancelAnimationFrame(request);
      request=previous=0;
      if(draw)canvas.dataset.state="paused";
    }
    function schedule() {
      if(draw&&active&&!request) {
        canvas.dataset.state="running";
        request=requestAnimationFrame(render);
      }
    }
    function play() {active=true;schedule();}
    function dispose() {
      pause();
      abort.abort();
      canvas.remove();
      draw?.release();
      draw=null;
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    }
    function fail() {if(!signal.aborted)onError();}
    const source=suffix=>asset("img/rig/"+art+suffix);
    async function texture(suffix) {
      const url=source(suffix+".webp");
      let fallback;
      // Decode the compressed file off the main thread where supported.
      // In browsers without bitmap decoding, keep the HTMLImageElement path.
      if(typeof createImageBitmap==="function") {
        const response=await fetch(url,{signal});
        if(!response.ok)throw Error("texture");
        const bytes=await response.blob();
        if(signal.aborted)return;
        try {return await createImageBitmap(bytes,{premultiplyAlpha:"premultiply"});}
        catch {fallback=URL.createObjectURL(bytes);}
      }
      try {
        const image=new Image();
        image.decoding="async";
        image.src=fallback||url;
        await image.decode();
        return image;
      } finally {
        if(fallback)URL.revokeObjectURL(fallback);
      }
    }
    async function load() {
      if(!gl)throw Error("WebGL2 unavailable");
      const json=source(".json");
      const description=json.startsWith("data:")?JSON.parse(atob(json.split(",")[1])):
        fetch(json,{signal}).then(r=>{if(!r.ok)throw Error("rig");return r.json();});
      const results=await Promise.allSettled([description,texture("-base"),texture("-layers")]);
      const [record,base,bank]=results.map(result=>result.value);
      try {
        if(signal.aborted)return;
        if(!record||!base||!bank)throw Error("art unavailable");
        draw=renderer(gl,record,base,bank);
      } finally {
        base?.close?.();
        bank?.close?.();
      }
      canvas.dataset.state="paused";
      schedule();
    }
    canvas.dataset.state="loading";
    canvas.addEventListener("webglcontextlost",fail,{signal});
    picture.after(canvas);
    load().catch(fail);
    return {art,play,pause,dispose};
  }
  // The separate, offline layer inspector shares this exact player.
  window.LanternArtwork={mount,renderer};
})();
