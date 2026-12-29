import * as T from 'three';

// Thin automotive glazing. The directions are evaluated in the local cab,
// so the dashboard glint stays fixed to the vehicle while looking around.
export function cabGlass(low) {
  const clock=new T.Vector4(), glint=new T.Vector3(), sun=new T.Color();
  function material(front){
    const m=new T.ShaderMaterial({
      transparent:true,side:T.DoubleSide,depthWrite:false,toneMapped:false,
      uniforms:{weather:{value:clock},keyDir:{value:glint},sunlight:{value:sun}},
      vertexShader:`varying vec3 point,axis;void main(){
        vec4 q=modelMatrix*vec4(position,1.);
        point=q.xyz;axis=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*q;
      }`,
      fragmentShader:`
      varying vec3 point,axis;
      uniform vec4 weather;
      uniform vec3 keyDir,sunlight;
      float gn(vec2 p){vec3 v=fract(p.xyx*.1031);v+=dot(v,v.zxy+31.3);return fract((v.y+v.x)*v.z);}
      // Seconds since a sweeping blade covered this point. Both passes
      // use exactly the same angle and pivots as the physical linkage.
      float age(vec2 p){
        float a=atan(p.x,p.y),r=length(p);
        if(a>1.49||a<-.43||r<.252||r>1.146)return 1.;
        float f=acos(clamp((a-.53)/.96,-1.,1.))/6.283185;
        return min(fract(weather.x-f),fract(weather.x+f));
      }
      float bead(vec2 p,float scale,float fill){
        vec2 cell=p*scale;
        float id=gn(floor(cell));
        vec2 c=fract(cell)-vec2(.24+.52*fract(id*19.),.25+.47*fract(id*7.7));
        c.y*=.84;
        float r=length(c);
        float a=1.-smoothstep(.088,.20,r);
        float aa=1.-smoothstep(.6,2.1,length(fwidth(cell)));
        return a*aa*smoothstep(1.-fill,1.02-fill,id)*(.44+.5*smoothstep(-.03,.09,-c.y));
      }
      void main(){
        vec3 v=normalize(point-cameraPosition), n=normalize(axis), ray=reflect(v,n);
        float phase=weather.x,rain=weather.y,night=weather.z;
        float f=pow(1.-abs(dot(v,n)),4.);
        vec3 col=mix(vec3(.27,.40,.43),vec3(.025,.051,.065),night);
        float cover=.041+f*.135;
        float sparkle=pow(max(0.,dot(ray,keyDir)),213.);
        col+=sunlight*sparkle;
        vec2 p=vec2(${front?'point.z':'point.x'},point.y);
        ${front?`
          vec2 q=point.zy+(1.37-point.y)*ray.zy/min(ray.y,-.015);
          float dial=exp(-dot((q-vec2(-.66,1.37))*vec2(5.,4.),(q-vec2(-.66,1.37))*vec2(5.,4.)));
          float dash=(1.-smoothstep(-.36,-.06,ray.y));
          col=mix(col,vec3(.023,.032,.037)+dial*vec3(.05,.12,.14)*night,dash);
          cover+=dash*.064;
          float edge=1.-smoothstep(.01,.07,min(1.159-abs(point.z),min(2.646-point.y,point.y-1.21)));
          col*=1.-edge*.88;cover+=edge*.65;
        `:`
          float line=1.-smoothstep(.0,.065,abs(ray.y-.23));
          col+=vec3(.38,.34,.27)*line*(.21+night);
          cover+=.042;
        `}
        if(rain>.015){
          float clear=${front?'min(age(p-vec2(-.78,1.234)),age(p-vec2(.24,1.234)))':'1.'};
          float film=rain*(.026+.79*smoothstep(0.,.91,clear));
          float drops=bead(p,33.,film*.6);
          ${low?'':`drops+=bead(p*vec2(.91,1.)+1.97,64.,film*.51);
          vec2 g=p*vec2(23.,9.);
          g.y+=weather.w*(.39+.74*gn(vec2(floor(g.x),0.)));
          float line=1.-smoothstep(.02,.065,abs(fract(g.x)-.45));
          drops+=line*smoothstep(.965,.999,gn(floor(g)))*film*.58;`}
          col=mix(col,vec3(.81,.88,.94)*(.81-.55*night),min(1.,drops*2.4));
          cover+=drops*.44;
        }
        gl_FragColor=vec4(col,min(.84,cover));
        #include <colorspace_fragment>
      }`
    });
    return m;
  }
  return {windshield:material(true),side:material(false),update(phase,rain,night,t,light){
    clock.set(phase,rain,night,t%4096);
    glint.copy(light.position).normalize();sun.copy(light.color).multiplyScalar(light.intensity);
  }};
}
