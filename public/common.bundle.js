import{createFrameLoop as b0,buildNav as w0,clamp as l,initMobileHints as H0,initMobileInfoPanels as S0,initSceneAccessibility as p2,reducedMotion as w2,revealRailButton as P0,setText as R0}from"./chrome.js?v=20261227-1";import*as X from"three";function e2(Z){let _=[],F=[],G=[],I=[],O=40;function L(b,x,R){b.normalize(),x.addScaledVector(b,-b.dot(x)).setLength(R);for(let c=0;c<=40;c++){let n=_.length/3;for(let N2 of[0,1])_.push(b.x,b.y,b.z),F.push(x.x,x.y,x.z),G.push(c/40,N2);if(c<40)I.push(n,n+1,n+2,n+2,n+1,n+3)}}let C=Z.Vector3;L(new C(0.6,0.67,-0.45),new C(-0.75,0.65,0.1),0.16),L(new C(-0.77,0.49,0.42),new C(-0.16,-0.78,0.57),0.105);for(let b=0;b<18;b++){let x=b*Math.PI*(3-Math.sqrt(5)),R=new C().setFromSphericalCoords(1,Math.acos((b-8.5)/9),x);L(R,new C(Math.cos(x),Math.sin(3*x),-Math.sin(x)),0.065+0.03*Math.cos(b))}let T=new Z.BufferGeometry;return T.setAttribute("position",new Z.Float32BufferAttribute(_,3)),T.setAttribute("sweep",new Z.Float32BufferAttribute(F,3)),T.setAttribute("uv",new Z.Float32BufferAttribute(G,2)),T.setIndex(I),T.boundingSphere=new Z.Sphere(new C,1.35),T}function x2(Z,_,F,G){let I={uniforms:F,transparent:!0,depthWrite:!1,blending:Z.AdditiveBlending},O=new Z.Mesh(new Z.SphereGeometry(1.5,96,64),new Z.ShaderMaterial({...I,side:Z.BackSide,vertexShader:`
      varying vec3 vPos, vRay;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vPos = position;
        vRay = mv.xyz * mat3(modelViewMatrix);
        gl_Position = projectionMatrix * mv;
      }`,fragmentShader:G+`
      uniform float uTime;
      varying vec3 vPos, vRay;
      void main() {
        // Closest approach of this sightline to the Sun, in solar radii.
        vec3 ray = normalize(vRay);
        vec3 foot = vPos - ray * dot(vPos, ray);
        float h = max(0.0, length(foot) - 1.0);
        vec3 dir = normalize(foot);
        float flow = 0.04 * uTime - h;
        float fan = snoise(4.5 * dir + flow * 0.35);
        float plume = snoise(22.0 * dir + 0.48 * fan + flow);
        float wisps = snoise(84.0 * dir + 0.7 * plume + flow);
        float streams = pow(max(0.0, 0.7 + 0.6 * fan + 0.32 * plume + 0.21 * wisps), 2.0);
        float light = 0.72 * exp(-32.0 * h) + (0.14 + 0.43 * streams) * exp(-10.0 * h);
        light *= 1.0 - smoothstep(0.34, 0.49, h);
        gl_FragColor = vec4(vec3(1.0, 0.27, 0.061) * light, 1.0);
      }`})),L=new Z.Mesh(e2(Z),new Z.ShaderMaterial({...I,side:Z.DoubleSide,forceSinglePass:!0,vertexShader:`
      uniform float uTime;
      attribute vec3 sweep;
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        vUv = uv;
        vPhase = uTime * 0.36 + dot(position, vec3(13.0, 19.0, 7.0));
        float angle = 3.14159265 * uv.x;
        float arch = sin(angle);
        float rise = 0.89 + 0.21 * sin(vPhase) + 0.09 * sin(3.0 * angle + vPhase);
        float bend = arch * (0.25 * cos(vPhase) + 0.11 * sin(4.0 * angle + vPhase));
        vec3 dir = normalize(position + sweep * (cos(angle) * mix(0.66, 1.2, uv.y) + bend));
        float h = length(sweep) * arch * rise * mix(0.65, 1.3, uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(dir * (0.995 + h), 1.0);
      }`,fragmentShader:`
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        float flow = vUv.x * 14.0 - vPhase * 3.5;
        float band = vUv.y + 0.062 * sin(flow + 3.0 * vUv.y) + 0.034 * sin(flow * 3.0 + vUv.y * 8.0);
        float thread = 0.5 + 0.5 * cos(band * 31.0 + sin(band * 14.0 + flow));
        float hot = mix(thread * thread, 0.375, smoothstep(0.06, 0.19, fwidth(band)));
        float veil = sin(vUv.y * 3.14159265) * (0.69 + 0.31 * sin(flow + band * 7.0));
        vec3 light = vec3(0.53, 0.021, 0.002) + hot * vec3(1.9, 0.46, 0.058);
        gl_FragColor = vec4(light * veil, 1.0);
      }`}));return O.add(L),O.scale.setScalar(_),O}function Z0(Z,_){_.setDrawRange(0,0),new Z.FileLoader().setResponseType("arraybuffer").load("/assets/stars/field.bin",(F)=>{let G=new DataView(F),I=G.byteLength/6;if(!Number.isInteger(I))return;let O=new Float32Array(I*3),L=new Float32Array(I*2);for(let C=0;C<I;C++){let T=C*6,b=G.getUint16(T,!0)*(2*Math.PI/65536),x=(G.getUint16(T+2,!0)/65535-0.5)*Math.PI;O[C*3]=Math.cos(x)*Math.cos(b),O[C*3+1]=Math.sin(x),O[C*3+2]=-Math.cos(x)*Math.sin(b),L[C*2]=G.getInt8(T+4)/20,L[C*2+1]=G.getUint8(T+5)/64-0.5}_.setAttribute("position",new Z.BufferAttribute(O,3)),_.setAttribute("photometry",new Z.BufferAttribute(L,2)),_.setDrawRange(0,I)})}function $0(Z,_,F){let G=new Z.TextureLoader().load("/assets/stars/milky-way.webp");G.wrapS=Z.RepeatWrapping;let I=new Uint8Array(65536);for(let C=0;C<I.length;C++)I[C]=255*F()**6;let O=new Z.DataTexture(I,256,256,Z.RedFormat);O.wrapS=O.wrapT=Z.RepeatWrapping,O.generateMipmaps=!0,O.minFilter=Z.LinearMipmapLinearFilter,O.magFilter=Z.LinearFilter,O.needsUpdate=!0;let L=new Z.Mesh(new Z.SphereGeometry(1,64,32),new Z.ShaderMaterial({side:Z.BackSide,transparent:!0,depthWrite:!1,blending:Z.AdditiveBlending,uniforms:{light:{value:G},grain:{value:O},uExposure:_},vertexShader:`
  vec4 skyPosition(vec3 direction) {
    vec3 ray = mat3(modelViewMatrix) * direction;
    return (projectionMatrix * vec4(ray, 1.0)).xyww;
  }

      varying vec2 chart;
      void main() {
        // The SVS map is centred on RA 0h, with RA increasing to the left.
        chart = vec2(1.0 - uv.x, uv.y);
        gl_Position = skyPosition(position);
      }`,fragmentShader:`
      varying vec2 chart;
      uniform sampler2D light;
      uniform sampler2D grain;
      uniform float uExposure;
      void main() {
        float density = texture2D(light, chart).r;
        vec3 tint = mix(vec3(0.45, 0.65, 1.0), vec3(1.0, 0.84, 0.72), density);
        float fine = texture2D(grain, chart * vec2(48.0, 24.0)).r;
        float glow = density * (0.070 - 0.036 * density + 0.052 * fine);
        gl_FragColor = vec4(tint * glow * uExposure, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}));return L.frustumCulled=!1,L.renderOrder=-1,L}function y2(Z,_,F){let G={value:1},I={value:1},O=new Z.BufferGeometry,L=new Z.Points(O,new Z.ShaderMaterial({uniforms:{uExposure:G,uScale:I},transparent:!0,depthWrite:!1,blending:Z.AdditiveBlending,vertexShader:`
  vec4 skyPosition(vec3 direction) {
    vec3 ray = mat3(modelViewMatrix) * direction;
    return (projectionMatrix * vec4(ray, 1.0)).xyww;
  }

      attribute vec2 photometry;
      uniform float uScale;
      varying vec3 tint;
      varying float size, brightness, rays;
      void main() {
        // Compress the visual magnitude range for screen contrast. B-V sets
        // the hue, from hot blue-white through neutral to cool amber.
        float mag = photometry.x, bv = photometry.y;
        tint = mix(vec3(0.54, 0.74, 1.0), vec3(1.0), smoothstep(-0.25, 0.5, bv));
        tint = mix(tint, vec3(1.0, 0.54, 0.27), smoothstep(0.5, 1.8, bv));
        brightness = exp2(1.38 - 0.72 * mag);
        rays = 1.0 - smoothstep(0.0, 1.8, mag);
        size = 3.6 + 9.4 * (1.0 - smoothstep(1.0, 5.2, mag)) + 18.0 * rays;
        gl_PointSize = size * uScale;
        gl_Position = skyPosition(position);
      }`,fragmentShader:`
      uniform float uExposure;
      varying vec3 tint;
      varying float size, brightness, rays;
      void main() {
        vec2 p = abs(gl_PointCoord - 0.5) * size;
        float r2 = dot(p, p);
        if (rays < 0.005 && r2 > 18.0) discard;
        float core = exp(-r2 / (0.77 + 0.39 * brightness));
        float halo = 0.023 * exp(-r2 / 11.0);
        float spikes = rays > 0.005 ? 0.095 * rays * exp(-3.8 * min(p.x, p.y) - 0.29 * sqrt(r2)) : 0.0;
        gl_FragColor = vec4(tint * brightness * uExposure * (core + halo + spikes), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}));L.name="Stars",L.frustumCulled=!1,L.renderOrder=-2,L.rotation.x=-Z.MathUtils.degToRad(23.4392911),L.add($0(Z,G,F)),Z0(Z,O);let C=new Z.Vector3,T=new Z.Vector3;return L.onBeforeRender=(b,x,R)=>{I.value=b.getPixelRatio(),C.set(0,0,0).unproject(R).sub(R.position).normalize(),T.subVectors(_.position,_.isDirectionalLight?_.target.position:R.position).normalize();let c=_.visible?Z.MathUtils.smoothstep(C.dot(T),0.42,0.99):0;G.value=1-0.7*c},{points:L}}import{HalfFloatType as _0,NoBlending as X0,Timer as G0,Vector2 as u2,WebGLRenderTarget as F0}from"three";var e={name:"CopyShader",uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform float opacity;

		uniform sampler2D tDiffuse;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );
			gl_FragColor = opacity * texel;


		}`};import{ShaderMaterial as E2,UniformsUtils as I0}from"three";import{BufferGeometry as q0,Float32BufferAttribute as T2,OrthographicCamera as J0,Mesh as K0}from"three";class i{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error("THREE.Pass: .render() must be implemented in derived pass.")}dispose(){}}var Y0=new J0(-1,1,1,-1,0,1);class g2 extends q0{constructor(){super();this.setAttribute("position",new T2([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute("uv",new T2([0,2,0,0,2,0],2))}}var Q0=new g2;class t{constructor(Z){this._mesh=new K0(Q0,Z)}dispose(){this._mesh.geometry.dispose()}render(Z){Z.render(this._mesh,Y0)}get material(){return this._mesh.material}set material(Z){this._mesh.material=Z}}class q2 extends i{constructor(Z,_="tDiffuse"){super();if(this.textureID=_,this.uniforms=null,this.material=null,Z instanceof E2)this.uniforms=Z.uniforms,this.material=Z;else if(Z)this.uniforms=I0.clone(Z.uniforms),this.material=new E2({name:Z.name!==void 0?Z.name:"unspecified",defines:Object.assign({},Z.defines),uniforms:this.uniforms,vertexShader:Z.vertexShader,fragmentShader:Z.fragmentShader});this._fsQuad=new t(this.material)}render(Z,_,F){if(this.uniforms[this.textureID])this.uniforms[this.textureID].value=F.texture;if(this._fsQuad.material=this.material,this.renderToScreen)Z.setRenderTarget(null),this._fsQuad.render(Z);else{if(Z.setRenderTarget(_),this.clear)Z.clear(Z.autoClearColor,Z.autoClearDepth,Z.autoClearStencil);this._fsQuad.render(Z)}}dispose(){this.material.dispose(),this._fsQuad.dispose()}}class G2 extends i{constructor(Z,_){super();this.scene=Z,this.camera=_,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(Z,_,F){let G=Z.getContext(),I=Z.state;I.buffers.color.setMask(!1),I.buffers.depth.setMask(!1),I.buffers.color.setLocked(!0),I.buffers.depth.setLocked(!0);let O,L;if(this.inverse)O=0,L=1;else O=1,L=0;if(I.buffers.stencil.setTest(!0),I.buffers.stencil.setOp(G.REPLACE,G.REPLACE,G.REPLACE),I.buffers.stencil.setFunc(G.ALWAYS,O,4294967295),I.buffers.stencil.setClear(L),I.buffers.stencil.setLocked(!0),Z.setRenderTarget(F),this.clear)Z.clear();if(Z.render(this.scene,this.camera),Z.setRenderTarget(_),this.clear)Z.clear();Z.render(this.scene,this.camera),I.buffers.color.setLocked(!1),I.buffers.depth.setLocked(!1),I.buffers.color.setMask(!0),I.buffers.depth.setMask(!0),I.buffers.stencil.setLocked(!1),I.buffers.stencil.setFunc(G.EQUAL,1,4294967295),I.buffers.stencil.setOp(G.KEEP,G.KEEP,G.KEEP),I.buffers.stencil.setLocked(!0)}}class L2 extends i{constructor(){super();this.needsSwap=!1}render(Z){Z.state.buffers.stencil.setLocked(!1),Z.state.buffers.stencil.setTest(!1)}}class A2{constructor(Z,_){if(this.renderer=Z,this._pixelRatio=Z.getPixelRatio(),_===void 0){let F=Z.getSize(new u2);this._width=F.width,this._height=F.height,_=new F0(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:_0}),_.texture.name="EffectComposer.rt1"}else this._width=_.width,this._height=_.height;this.renderTarget1=_,this.renderTarget2=_.clone(),this.renderTarget2.texture.name="EffectComposer.rt2",this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new q2(e),this.copyPass.material.blending=X0,this.timer=new G0}swapBuffers(){let Z=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=Z}addPass(Z){this.passes.push(Z),Z.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(Z,_){this.passes.splice(_,0,Z),Z.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(Z){let _=this.passes.indexOf(Z);if(_!==-1)this.passes.splice(_,1)}isLastEnabledPass(Z){for(let _=Z+1;_<this.passes.length;_++)if(this.passes[_].enabled)return!1;return!0}render(Z){if(this.timer.update(),Z===void 0)Z=this.timer.getDelta();let _=this.renderer.getRenderTarget(),F=!1;for(let G=0,I=this.passes.length;G<I;G++){let O=this.passes[G];if(O.enabled===!1)continue;if(O.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(G),O.render(this.renderer,this.writeBuffer,this.readBuffer,Z,F),O.needsSwap){if(F){let L=this.renderer.getContext(),C=this.renderer.state.buffers.stencil;C.setFunc(L.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,Z),C.setFunc(L.EQUAL,1,4294967295)}this.swapBuffers()}if(G2!==void 0){if(O instanceof G2)F=!0;else if(O instanceof L2)F=!1}}this.renderer.setRenderTarget(_)}reset(Z){if(Z===void 0){let _=this.renderer.getSize(new u2);this._pixelRatio=this.renderer.getPixelRatio(),this._width=_.width,this._height=_.height,Z=this.renderTarget1.clone(),Z.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=Z,this.renderTarget2=Z.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(Z,_){this._width=Z,this._height=_;let F=this._width*this._pixelRatio,G=this._height*this._pixelRatio;this.renderTarget1.setSize(F,G),this.renderTarget2.setSize(F,G);for(let I=0;I<this.passes.length;I++)this.passes[I].setSize(F,G)}setPixelRatio(Z){this._pixelRatio=Z,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}}import{Vector2 as N0}from"three";var h2={name:"FXAAShader",uniforms:{tDiffuse:{value:null},resolution:{value:new N0(0.0009765625,0.001953125)}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform sampler2D tDiffuse;
		uniform vec2 resolution;
		varying vec2 vUv;

		#define EDGE_STEP_COUNT 6
		#define EDGE_GUESS 8.0
		#define EDGE_STEPS 1.0, 1.5, 2.0, 2.0, 2.0, 4.0
		const float edgeSteps[EDGE_STEP_COUNT] = float[EDGE_STEP_COUNT]( EDGE_STEPS );

		float _ContrastThreshold = 0.0312;
		float _RelativeThreshold = 0.063;
		float _SubpixelBlending = 1.0;

		vec4 Sample( sampler2D  tex2D, vec2 uv ) {

			return texture( tex2D, uv );

		}

		float SampleLuminance( sampler2D tex2D, vec2 uv ) {

			return dot( Sample( tex2D, uv ).rgb, vec3( 0.3, 0.59, 0.11 ) );

		}

		float SampleLuminance( sampler2D tex2D, vec2 texSize, vec2 uv, float uOffset, float vOffset ) {

			uv += texSize * vec2(uOffset, vOffset);
			return SampleLuminance(tex2D, uv);

		}

		struct LuminanceData {

			float m, n, e, s, w;
			float ne, nw, se, sw;
			float highest, lowest, contrast;

		};

		LuminanceData SampleLuminanceNeighborhood( sampler2D tex2D, vec2 texSize, vec2 uv ) {

			LuminanceData l;
			l.m = SampleLuminance( tex2D, uv );
			l.n = SampleLuminance( tex2D, texSize, uv,  0.0,  1.0 );
			l.e = SampleLuminance( tex2D, texSize, uv,  1.0,  0.0 );
			l.s = SampleLuminance( tex2D, texSize, uv,  0.0, -1.0 );
			l.w = SampleLuminance( tex2D, texSize, uv, -1.0,  0.0 );

			l.ne = SampleLuminance( tex2D, texSize, uv,  1.0,  1.0 );
			l.nw = SampleLuminance( tex2D, texSize, uv, -1.0,  1.0 );
			l.se = SampleLuminance( tex2D, texSize, uv,  1.0, -1.0 );
			l.sw = SampleLuminance( tex2D, texSize, uv, -1.0, -1.0 );

			l.highest = max( max( max( max( l.n, l.e ), l.s ), l.w ), l.m );
			l.lowest = min( min( min( min( l.n, l.e ), l.s ), l.w ), l.m );
			l.contrast = l.highest - l.lowest;
			return l;

		}

		bool ShouldSkipPixel( LuminanceData l ) {

			float threshold = max( _ContrastThreshold, _RelativeThreshold * l.highest );
			return l.contrast < threshold;

		}

		float DeterminePixelBlendFactor( LuminanceData l ) {

			float f = 2.0 * ( l.n + l.e + l.s + l.w );
			f += l.ne + l.nw + l.se + l.sw;
			f *= 1.0 / 12.0;
			f = abs( f - l.m );
			f = clamp( f / l.contrast, 0.0, 1.0 );

			float blendFactor = smoothstep( 0.0, 1.0, f );
			return blendFactor * blendFactor * _SubpixelBlending;

		}

		struct EdgeData {

			bool isHorizontal;
			float pixelStep;
			float oppositeLuminance, gradient;

		};

		EdgeData DetermineEdge( vec2 texSize, LuminanceData l ) {

			EdgeData e;
			float horizontal =
				abs( l.n + l.s - 2.0 * l.m ) * 2.0 +
				abs( l.ne + l.se - 2.0 * l.e ) +
				abs( l.nw + l.sw - 2.0 * l.w );
			float vertical =
				abs( l.e + l.w - 2.0 * l.m ) * 2.0 +
				abs( l.ne + l.nw - 2.0 * l.n ) +
				abs( l.se + l.sw - 2.0 * l.s );
			e.isHorizontal = horizontal >= vertical;

			float pLuminance = e.isHorizontal ? l.n : l.e;
			float nLuminance = e.isHorizontal ? l.s : l.w;
			float pGradient = abs( pLuminance - l.m );
			float nGradient = abs( nLuminance - l.m );

			e.pixelStep = e.isHorizontal ? texSize.y : texSize.x;

			if (pGradient < nGradient) {

				e.pixelStep = -e.pixelStep;
				e.oppositeLuminance = nLuminance;
				e.gradient = nGradient;

			} else {

				e.oppositeLuminance = pLuminance;
				e.gradient = pGradient;

			}

			return e;

		}

		float DetermineEdgeBlendFactor( sampler2D  tex2D, vec2 texSize, LuminanceData l, EdgeData e, vec2 uv ) {

			vec2 uvEdge = uv;
			vec2 edgeStep;
			if (e.isHorizontal) {

				uvEdge.y += e.pixelStep * 0.5;
				edgeStep = vec2( texSize.x, 0.0 );

			} else {

				uvEdge.x += e.pixelStep * 0.5;
				edgeStep = vec2( 0.0, texSize.y );

			}

			float edgeLuminance = ( l.m + e.oppositeLuminance ) * 0.5;
			float gradientThreshold = e.gradient * 0.25;

			vec2 puv = uvEdge + edgeStep * edgeSteps[0];
			float pLuminanceDelta = SampleLuminance( tex2D, puv ) - edgeLuminance;
			bool pAtEnd = abs( pLuminanceDelta ) >= gradientThreshold;

			for ( int i = 1; i < EDGE_STEP_COUNT && !pAtEnd; i++ ) {

				puv += edgeStep * edgeSteps[i];
				pLuminanceDelta = SampleLuminance( tex2D, puv ) - edgeLuminance;
				pAtEnd = abs( pLuminanceDelta ) >= gradientThreshold;

			}

			if ( !pAtEnd ) {

				puv += edgeStep * EDGE_GUESS;

			}

			vec2 nuv = uvEdge - edgeStep * edgeSteps[0];
			float nLuminanceDelta = SampleLuminance( tex2D, nuv ) - edgeLuminance;
			bool nAtEnd = abs( nLuminanceDelta ) >= gradientThreshold;

			for ( int i = 1; i < EDGE_STEP_COUNT && !nAtEnd; i++ ) {

				nuv -= edgeStep * edgeSteps[i];
				nLuminanceDelta = SampleLuminance( tex2D, nuv ) - edgeLuminance;
				nAtEnd = abs( nLuminanceDelta ) >= gradientThreshold;

			}

			if ( !nAtEnd ) {

				nuv -= edgeStep * EDGE_GUESS;

			}

			float pDistance, nDistance;
			if ( e.isHorizontal ) {

				pDistance = puv.x - uv.x;
				nDistance = uv.x - nuv.x;

			} else {

				pDistance = puv.y - uv.y;
				nDistance = uv.y - nuv.y;

			}

			float shortestDistance;
			bool deltaSign;
			if ( pDistance <= nDistance ) {

				shortestDistance = pDistance;
				deltaSign = pLuminanceDelta >= 0.0;

			} else {

				shortestDistance = nDistance;
				deltaSign = nLuminanceDelta >= 0.0;

			}

			if ( deltaSign == ( l.m - edgeLuminance >= 0.0 ) ) {

				return 0.0;

			}

			return 0.5 - shortestDistance / ( pDistance + nDistance );

		}

		vec4 ApplyFXAA( sampler2D  tex2D, vec2 texSize, vec2 uv ) {

			LuminanceData luminance = SampleLuminanceNeighborhood( tex2D, texSize, uv );
			if ( ShouldSkipPixel( luminance ) ) {

				return Sample( tex2D, uv );

			}

			float pixelBlend = DeterminePixelBlendFactor( luminance );
			EdgeData edge = DetermineEdge( texSize, luminance );
			float edgeBlend = DetermineEdgeBlendFactor( tex2D, texSize, luminance, edge, uv );
			float finalBlend = max( pixelBlend, edgeBlend );

			if (edge.isHorizontal) {

				uv.y += edge.pixelStep * finalBlend;

			} else {

				uv.x += edge.pixelStep * finalBlend;

			}

			return Sample( tex2D, uv );

		}

		void main() {

			gl_FragColor = ApplyFXAA( tDiffuse, resolution.xy, vUv );

		}`};class k2 extends q2{constructor(){super(h2)}setSize(Z,_){this.material.uniforms.resolution.value.set(1/Z,1/_)}}import{ColorManagement as O0,RawShaderMaterial as j0,UniformsUtils as U0,LinearToneMapping as C0,ReinhardToneMapping as V0,CineonToneMapping as W0,AgXToneMapping as M0,ACESFilmicToneMapping as D0,NeutralToneMapping as B0,CustomToneMapping as L0,SRGBTransfer as A0}from"three";var J2={name:"OutputShader",uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
		precision highp float;

		uniform mat4 modelViewMatrix;
		uniform mat4 projectionMatrix;

		attribute vec3 position;
		attribute vec2 uv;

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		precision highp float;

		uniform sampler2D tDiffuse;

		#include <tonemapping_pars_fragment>
		#include <colorspace_pars_fragment>

		varying vec2 vUv;

		void main() {

			gl_FragColor = texture2D( tDiffuse, vUv );

			// tone mapping

			#ifdef LINEAR_TONE_MAPPING

				gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );

			#elif defined( REINHARD_TONE_MAPPING )

				gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );

			#elif defined( CINEON_TONE_MAPPING )

				gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );

			#elif defined( ACES_FILMIC_TONE_MAPPING )

				gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );

			#elif defined( AGX_TONE_MAPPING )

				gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );

			#elif defined( NEUTRAL_TONE_MAPPING )

				gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );

			#elif defined( CUSTOM_TONE_MAPPING )

				gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );

			#endif

			// color space

			#ifdef SRGB_TRANSFER

				gl_FragColor = sRGBTransferOETF( gl_FragColor );

			#endif

		}`};class v2 extends i{constructor(){super();this.isOutputPass=!0,this.uniforms=U0.clone(J2.uniforms),this.material=new j0({name:J2.name,uniforms:this.uniforms,vertexShader:J2.vertexShader,fragmentShader:J2.fragmentShader}),this._fsQuad=new t(this.material),this._outputColorSpace=null,this._toneMapping=null}render(Z,_,F){if(this.uniforms.tDiffuse.value=F.texture,this.uniforms.toneMappingExposure.value=Z.toneMappingExposure,this._outputColorSpace!==Z.outputColorSpace||this._toneMapping!==Z.toneMapping){if(this._outputColorSpace=Z.outputColorSpace,this._toneMapping=Z.toneMapping,this.material.defines={},O0.getTransfer(this._outputColorSpace)===A0)this.material.defines.SRGB_TRANSFER="";if(this._toneMapping===C0)this.material.defines.LINEAR_TONE_MAPPING="";else if(this._toneMapping===V0)this.material.defines.REINHARD_TONE_MAPPING="";else if(this._toneMapping===W0)this.material.defines.CINEON_TONE_MAPPING="";else if(this._toneMapping===D0)this.material.defines.ACES_FILMIC_TONE_MAPPING="";else if(this._toneMapping===M0)this.material.defines.AGX_TONE_MAPPING="";else if(this._toneMapping===B0)this.material.defines.NEUTRAL_TONE_MAPPING="";else if(this._toneMapping===L0)this.material.defines.CUSTOM_TONE_MAPPING="";this.material.needsUpdate=!0}if(this.renderToScreen===!0)Z.setRenderTarget(null),this._fsQuad.render(Z);else{if(Z.setRenderTarget(_),this.clear)Z.clear(Z.autoClearColor,Z.autoClearDepth,Z.autoClearStencil);this._fsQuad.render(Z)}}dispose(){this.material.dispose(),this._fsQuad.dispose()}}import{Color as k0}from"three";class z2 extends i{constructor(Z,_,F=null,G=null,I=null){super();this.scene=Z,this.camera=_,this.overrideMaterial=F,this.clearColor=G,this.clearAlpha=I,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this.isRenderPass=!0,this._oldClearColor=new k0}render(Z,_,F){let G=Z.autoClear;Z.autoClear=!1;let I,O;if(this.overrideMaterial!==null)O=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial;if(this.clearColor!==null)Z.getClearColor(this._oldClearColor),Z.setClearColor(this.clearColor,Z.getClearAlpha());if(this.clearAlpha!==null)I=Z.getClearAlpha(),Z.setClearAlpha(this.clearAlpha);if(this.clearDepth==!0)Z.clearDepth();if(Z.setRenderTarget(this.renderToScreen?null:F),this.clear===!0)Z.clear(Z.autoClearColor,Z.autoClearDepth,Z.autoClearStencil);if(Z.render(this.scene,this.camera),this.clearColor!==null)Z.setClearColor(this._oldClearColor);if(this.clearAlpha!==null)Z.setClearAlpha(I);if(this.overrideMaterial!==null)this.scene.overrideMaterial=O;Z.autoClear=G}}import{AdditiveBlending as z0,Color as l2,HalfFloatType as f2,MeshBasicMaterial as f0,ShaderMaterial as F2,UniformsUtils as c2,Vector2 as s,Vector3 as K2,WebGLRenderTarget as b2}from"three";import{Color as v0}from"three";var m2={name:"LuminosityHighPassShader",uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new v0(0)},defaultOpacity:{value:0}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform sampler2D tDiffuse;
		uniform vec3 defaultColor;
		uniform float defaultOpacity;
		uniform float luminosityThreshold;
		uniform float smoothWidth;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );

			float v = luminance( texel.xyz );

			vec4 outputColor = vec4( defaultColor.rgb, defaultOpacity );

			float alpha = smoothstep( luminosityThreshold, luminosityThreshold + smoothWidth, v );

			gl_FragColor = mix( outputColor, texel, alpha );

		}`};class a extends i{constructor(Z,_=1,F,G){super();this.strength=_,this.radius=F,this.threshold=G,this.resolution=Z!==void 0?new s(Z.x,Z.y):new s(256,256),this.clearColor=new l2(0,0,0),this.needsSwap=!1,this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let I=Math.round(this.resolution.x/2),O=Math.round(this.resolution.y/2);this.renderTargetBright=new b2(I,O,{type:f2}),this.renderTargetBright.texture.name="UnrealBloomPass.bright",this.renderTargetBright.texture.generateMipmaps=!1;for(let b=0;b<this.nMips;b++){let x=new b2(I,O,{type:f2});x.texture.name="UnrealBloomPass.h"+b,x.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(x);let R=new b2(I,O,{type:f2});R.texture.name="UnrealBloomPass.v"+b,R.texture.generateMipmaps=!1,this.renderTargetsVertical.push(R),I=Math.round(I/2),O=Math.round(O/2)}let L=m2;this.highPassUniforms=c2.clone(L.uniforms),this.highPassUniforms.luminosityThreshold.value=G,this.highPassUniforms.smoothWidth.value=0.01,this.materialHighPassFilter=new F2({uniforms:this.highPassUniforms,vertexShader:L.vertexShader,fragmentShader:L.fragmentShader}),this.separableBlurMaterials=[];let C=[6,10,14,18,22];I=Math.round(this.resolution.x/2),O=Math.round(this.resolution.y/2);for(let b=0;b<this.nMips;b++)this.separableBlurMaterials.push(this._getSeparableBlurMaterial(C[b])),this.separableBlurMaterials[b].uniforms.invSize.value=new s(1/I,1/O),I=Math.round(I/2),O=Math.round(O/2);this.compositeMaterial=this._getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=_,this.compositeMaterial.uniforms.bloomRadius.value=0.1;let T=[1,0.8,0.6,0.4,0.2];this.compositeMaterial.uniforms.bloomFactors.value=T,this.bloomTintColors=[new K2(1,1,1),new K2(1,1,1),new K2(1,1,1),new K2(1,1,1),new K2(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,this.copyUniforms=c2.clone(e.uniforms),this.blendMaterial=new F2({uniforms:this.copyUniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader,premultipliedAlpha:!0,blending:z0,depthTest:!1,depthWrite:!1,transparent:!0}),this._oldClearColor=new l2,this._oldClearAlpha=1,this._basic=new f0,this._fsQuad=new t(null)}dispose(){for(let Z=0;Z<this.renderTargetsHorizontal.length;Z++)this.renderTargetsHorizontal[Z].dispose();for(let Z=0;Z<this.renderTargetsVertical.length;Z++)this.renderTargetsVertical[Z].dispose();this.renderTargetBright.dispose();for(let Z=0;Z<this.separableBlurMaterials.length;Z++)this.separableBlurMaterials[Z].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this._basic.dispose(),this._fsQuad.dispose()}setSize(Z,_){let F=Math.round(Z/2),G=Math.round(_/2);this.renderTargetBright.setSize(F,G);for(let I=0;I<this.nMips;I++)this.renderTargetsHorizontal[I].setSize(F,G),this.renderTargetsVertical[I].setSize(F,G),this.separableBlurMaterials[I].uniforms.invSize.value=new s(1/F,1/G),F=Math.round(F/2),G=Math.round(G/2)}render(Z,_,F,G,I){Z.getClearColor(this._oldClearColor),this._oldClearAlpha=Z.getClearAlpha();let O=Z.autoClear;if(Z.autoClear=!1,Z.setClearColor(this.clearColor,0),I)Z.state.buffers.stencil.setTest(!1);if(this.renderToScreen)this._fsQuad.material=this._basic,this._basic.map=F.texture,Z.setRenderTarget(null),Z.clear(),this._fsQuad.render(Z);this.highPassUniforms.tDiffuse.value=F.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this._fsQuad.material=this.materialHighPassFilter,Z.setRenderTarget(this.renderTargetBright),Z.clear(),this._fsQuad.render(Z);let L=this.renderTargetBright;for(let C=0;C<this.nMips;C++)this._fsQuad.material=this.separableBlurMaterials[C],this.separableBlurMaterials[C].uniforms.colorTexture.value=L.texture,this.separableBlurMaterials[C].uniforms.direction.value=a.BlurDirectionX,Z.setRenderTarget(this.renderTargetsHorizontal[C]),Z.clear(),this._fsQuad.render(Z),this.separableBlurMaterials[C].uniforms.colorTexture.value=this.renderTargetsHorizontal[C].texture,this.separableBlurMaterials[C].uniforms.direction.value=a.BlurDirectionY,Z.setRenderTarget(this.renderTargetsVertical[C]),Z.clear(),this._fsQuad.render(Z),L=this.renderTargetsVertical[C];if(this._fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,Z.setRenderTarget(this.renderTargetsHorizontal[0]),Z.clear(),this._fsQuad.render(Z),this._fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,I)Z.state.buffers.stencil.setTest(!0);if(this.renderToScreen)Z.setRenderTarget(null),this._fsQuad.render(Z);else Z.setRenderTarget(F),this._fsQuad.render(Z);Z.setClearColor(this._oldClearColor,this._oldClearAlpha),Z.autoClear=O}_getSeparableBlurMaterial(Z){let _=[],F=Z/3;for(let G=0;G<Z;G++)_.push(0.39894*Math.exp(-0.5*G*G/(F*F))/F);return new F2({defines:{KERNEL_RADIUS:Z},uniforms:{colorTexture:{value:null},invSize:{value:new s(0.5,0.5)},direction:{value:new s(0.5,0.5)},gaussianCoefficients:{value:_}},vertexShader:`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,fragmentShader:`

				#include <common>

				varying vec2 vUv;

				uniform sampler2D colorTexture;
				uniform vec2 invSize;
				uniform vec2 direction;
				uniform float gaussianCoefficients[KERNEL_RADIUS];

				void main() {

					float weightSum = gaussianCoefficients[0];
					vec3 diffuseSum = texture2D( colorTexture, vUv ).rgb * weightSum;

					for ( int i = 1; i < KERNEL_RADIUS; i ++ ) {

						float x = float( i );
						float w = gaussianCoefficients[i];
						vec2 uvOffset = direction * invSize * x;
						vec3 sample1 = texture2D( colorTexture, vUv + uvOffset ).rgb;
						vec3 sample2 = texture2D( colorTexture, vUv - uvOffset ).rgb;
						diffuseSum += ( sample1 + sample2 ) * w;

					}

					gl_FragColor = vec4( diffuseSum, 1.0 );

				}`})}_getCompositeMaterial(Z){return new F2({defines:{NUM_MIPS:Z},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,fragmentShader:`

				varying vec2 vUv;

				uniform sampler2D blurTexture1;
				uniform sampler2D blurTexture2;
				uniform sampler2D blurTexture3;
				uniform sampler2D blurTexture4;
				uniform sampler2D blurTexture5;
				uniform float bloomStrength;
				uniform float bloomRadius;
				uniform float bloomFactors[NUM_MIPS];
				uniform vec3 bloomTintColors[NUM_MIPS];

				float lerpBloomFactor( const in float factor ) {

					float mirrorFactor = 1.2 - factor;
					return mix( factor, mirrorFactor, bloomRadius );

				}

				void main() {

					// 3.0 for backwards compatibility with previous alpha-based intensity
					vec3 bloom = 3.0 * bloomStrength * (
						lerpBloomFactor( bloomFactors[ 0 ] ) * bloomTintColors[ 0 ] * texture2D( blurTexture1, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 1 ] ) * bloomTintColors[ 1 ] * texture2D( blurTexture2, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 2 ] ) * bloomTintColors[ 2 ] * texture2D( blurTexture3, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 3 ] ) * bloomTintColors[ 3 ] * texture2D( blurTexture4, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 4 ] ) * bloomTintColors[ 4 ] * texture2D( blurTexture5, vUv ).rgb
					);

					float bloomAlpha = max( bloom.r, max( bloom.g, bloom.b ) );
					gl_FragColor = vec4( bloom, bloomAlpha );

				}`})}}a.BlurDirectionX=new s(1,0);a.BlurDirectionY=new s(0,1);var x0=function(){function Z(q,J){if(!(J>0))return 0;return 1-Math.pow(1-q,Math.min(J,0.1)*60)}function _(q){let J=q>>>0;return()=>{return J=J*1664525+1013904223>>>0,J/4294967296}}let F=`
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x*34.0)+1.0)*x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}
float fbm(vec3 p) {
  float f = 0.0; float a = 0.5;
  for (int i = 0; i < 5; i++) { f += a * snoise(p); p *= 2.02; a *= 0.5; }
  return f;
}
`;function G(q,J,K){let $=(h)=>h-Math.floor(h/289)*289,j=(h)=>$((h*34+1)*h),W=(q+J+K)/3,Y=Math.floor(q+W),A=Math.floor(J+W),N=Math.floor(K+W),z=(Y+A+N)/6,B=q-Y+z,v=J-A+z,f=K-N+z,y=B>=v?1:0,w=v>=f?1:0,g=f>=B?1:0,M=Math.min(y,1-g),D=Math.min(w,1-y),V=Math.min(g,1-w),U=Math.max(y,1-g),k=Math.max(w,1-y),S=Math.max(g,1-w),Q=[[B,v,f],[B-M+0.16666666666666666,v-D+0.16666666666666666,f-V+0.16666666666666666],[B-U+0.3333333333333333,v-k+0.3333333333333333,f-S+0.3333333333333333],[B-0.5,v-0.5,f-0.5]],H=$(Y),P=$(A),E=$(N),p=[0,M,U,1],d=[0,D,k,1],r=[0,V,S,1],Y2=0.142857142857,u=0.285714285714,o=-0.9285714285715,m=0.142857142857,$2=0;for(let h=0;h<4;h++){let S2=j(j(j(E+r[h])+P+d[h])+H+p[h]),U2=S2-49*Math.floor(S2*0.142857142857*0.142857142857),C2=Math.floor(U2*0.142857142857)*0.285714285714+-0.9285714285715,V2=Math.floor(U2-7*Math.floor(U2*0.142857142857))*0.285714285714+-0.9285714285715,P2=1-Math.abs(C2)-Math.abs(V2),R2=P2<=0?-1:0,Q2=C2+(Math.floor(C2)*2+1)*R2,I2=V2+(Math.floor(V2)*2+1)*R2,_2=P2,W2=1.79284291400159-0.85373472095314*(Q2*Q2+I2*I2+_2*_2);Q2*=W2,I2*=W2,_2*=W2;let[M2,D2,B2]=Q[h],X2=Math.max(0.6-(M2*M2+D2*D2+B2*B2),0);X2*=X2,$2+=X2*X2*(Q2*M2+I2*D2+_2*B2)}return 42*$2}function I(q,J,K,$,j){return new X.Mesh(new X.SphereGeometry(q,64,64),new X.ShaderMaterial({transparent:!0,side:X.BackSide,blending:X.AdditiveBlending,depthWrite:!1,uniforms:{c:{value:new X.Color(J)},b:{value:K},e:{value:$},m:{value:j}},vertexShader:`
          varying vec3 vN;
          void main() { vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,fragmentShader:`
          varying vec3 vN; uniform vec3 c; uniform float b; uniform float e; uniform float m;
          void main() {
            float intensity = pow(max(b - dot(vN, vec3(0.0, 0.0, 1.0)), 0.0), e);
            gl_FragColor = vec4(c, 1.0) * intensity * m;
          }`}))}function O(q){let J=new X.Group,K={uOutputScale:{value:1},uTime:{value:0}},$=new X.Mesh(new X.SphereGeometry(q,128,96),new X.ShaderMaterial({uniforms:K,vertexShader:`
          varying vec3 vPos, vN, vView;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vPos = position;
            vN = normalMatrix * normal;
            vView = -mv.xyz;
            gl_Position = projectionMatrix * mv;
          }`,fragmentShader:F+`
          varying vec3 vPos, vN, vView;
          uniform float uOutputScale, uTime;
          void main() {
            vec3 p = normalize(vPos);
            vec3 drift = uTime * vec3(0.036, 0.02, -0.03);
            float field = fbm(p * 5.2 + drift);
            float curl = snoise(p * 22.0 - drift + field);
            // Fade granules as they get smaller than a pixel, including at the limb.
            float pixel = length(fwidth(p));
            float cells = snoise(p * 86.0 + drift * 4.0 + curl * 0.45);
            float grain = snoise(p * 192.0 - drift * 6.0);
            float heat = 0.46 + 0.63 * field + 0.17 * curl;
            heat += cells * 0.205 * (1.0 - smoothstep(0.009, 0.03, pixel));
            heat += grain * 0.125 * (1.0 - smoothstep(0.004, 0.013, pixel));
            vec3 col = mix(vec3(0.46, 0.032, 0.002), vec3(0.99, 0.253, 0.016), smoothstep(0.07, 0.56, heat));
            col = mix(col, vec3(1.52, 0.99, 0.32), smoothstep(0.55, 0.98, heat));
            float limb = max(dot(normalize(vN), normalize(vView)), 0.0);
            col *= 0.36 + 0.64 * pow(limb, 0.6);
            gl_FragColor = vec4(col * 1.45 * uOutputScale, 1.0);
          }`})),j=I(q*1.014,16750407,0.7,2,0.65),W=x2(X,q,K,F);return J.add($,j,W),{group:J,core:$,inner:j,corona:W,uniforms:K}}function L(q){let J={uIntensity:{value:1},uSunDir:{value:new X.Vector3(-1,0,0)}},K=80.65*Math.PI/180,$=72.68*Math.PI/180;J.uMagNorth={value:new X.Vector3(Math.cos(K)*Math.cos($),Math.sin(K),Math.cos(K)*Math.sin($)).normalize()};let j=0.4,W=0.072,Y=0.028,A=1.2,N=0.21,z=0.59,B=512,v=96,f=J.uMagNorth.value,y=new X.Vector3().crossVectors(f,new X.Vector3(0,0,1)).normalize(),w=new X.Vector3().crossVectors(f,y).normalize(),g=(k,S,Q)=>{let H=0,P=0.5;for(let E=0;E<3;E++)H+=P*G(k,S,Q),k*=2.02,S*=2.02,Q*=2.02,P*=0.5;return H},M=new Uint8Array(B*v),D=new X.Vector3;for(let k=0;k<v;k++){let S=N+(k+0.5)/v*(z-N);for(let Q=0;Q<B;Q++){let H=(Q+0.5)/B*Math.PI*2-Math.PI;D.copy(f).multiplyScalar(Math.cos(S)).addScaledVector(y,Math.sin(S)*Math.cos(H)).addScaledVector(w,Math.sin(S)*Math.sin(H));let P=Y*G(D.x*3.2,D.y*3.2,D.z*3.2),E=Math.exp(-(((S-j-P)/W)**2)),p=0.5+0.5*Math.sin(H*16+g(D.x*4.6,D.y*4.6,D.z*4.6)*3);p=Math.max(p,0)**1.8;let d=0.62+0.38*g(D.x*6.2,D.y*6.2,D.z*6.2),r=E*(0.32+0.68*p)*d;M[k*B+Q]=Math.round(Math.sqrt(Math.min(Math.max(r/A,0),1))*255)}}let V=new X.DataTexture(M,B,v,X.RedFormat);V.wrapS=X.RepeatWrapping,V.wrapT=X.ClampToEdgeWrapping,V.magFilter=X.LinearFilter,V.minFilter=X.LinearFilter,V.needsUpdate=!0,J.uPattern={value:V};let U=new X.Mesh(new X.SphereGeometry(q,64,48),new X.ShaderMaterial({uniforms:J,transparent:!0,depthWrite:!1,blending:X.AdditiveBlending,side:X.FrontSide,vertexShader:`
          varying vec3 vPos;
          varying vec3 vViewN;
          varying vec3 vWorldN;
          void main() {
            vPos = position;
            vViewN = normalize(normalMatrix * normal);
            vWorldN = normalize(mat3(modelMatrix) * position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,fragmentShader:`
          varying vec3 vPos;
          varying vec3 vViewN;
          varying vec3 vWorldN;
          uniform vec3 uMagNorth;
          uniform vec3 uSunDir;
          uniform float uIntensity;
          uniform sampler2D uPattern;

          // Quiet oval ~23° from each magnetic pole and ~8° thick. Its small
          // irregularities are fixed to Earth and pre-baked into uPattern;
          // a single slow intensity envelope supplies the storm response
          // without per-pixel shimmer.
          const float COLAT_MIN = 0.21;
          const float COLAT_MAX = 0.59;
          const float CUTOFF = 0.008;
          // patches peaks a little above 1 because fbm3 is not normalised.
          const float PATCH_MAX = 1.2;

          void main() {
            vec3 p = normalize(vPos);
            vec3 magN = normalize(uMagNorth);
            float magColat = acos(clamp(abs(dot(p, magN)), 0.0, 1.0));
            // Everything the baked pattern can light sits inside this
            // colatitude ring; the rest of the shell pays nothing.
            if (magColat <= COLAT_MIN || magColat >= COLAT_MAX) discard;
            float night = 1.0 - smoothstep(-0.06, 0.18, dot(normalize(vWorldN), normalize(uSunDir)));
            float limb = 0.4 + 0.6 * pow(1.0 - abs(dot(normalize(vViewN), vec3(0.0, 0.0, 1.0))), 1.35);
            float envelope = night * limb * uIntensity;
            if (envelope * PATCH_MAX < CUTOFF) discard;

            vec3 magRef = normalize(cross(magN, vec3(0.0, 0.0, 1.0)));
            vec3 magE = normalize(cross(magN, magRef));
            float magLon = atan(dot(p, magE), dot(p, magRef));

            float shape = texture2D(uPattern, vec2(
              magLon / 6.28318530718 + 0.5,
              (magColat - COLAT_MIN) / (COLAT_MAX - COLAT_MIN)
            )).r;
            shape = shape * shape * PATCH_MAX;

            float glow = shape * envelope;

            float hue = clamp((magColat - 0.30) / 0.18, 0.0, 1.0);
            vec3 red = vec3(0.95, 0.20, 0.28);
            vec3 green = vec3(0.18, 1.0, 0.42);
            vec3 violet = vec3(0.52, 0.28, 1.0);
            vec3 col = mix(red, green, smoothstep(0.12, 0.55, hue));
            col = mix(col, violet, smoothstep(0.78, 1.0, hue) * 0.4);

            // Keep the surface output stable when adaptive quality enables or
            // disables bloom. The additive blend already reads as a glow.
            gl_FragColor = vec4(col * glow * 1.1, glow);
          }`}));return U.renderOrder=1,{mesh:U,uniforms:J}}function C(q,J,K){K=K||{};let $={target:K.target?K.target.clone():new X.Vector3(0,0,0),azimuth:K.azimuth!=null?K.azimuth:0.3,elevation:K.elevation!=null?K.elevation:0.2,distance:K.distance!=null?K.distance:11,onInput:K.onInput,interacting:!1};$.azimuthTarget=$.azimuth,$.elevationTarget=$.elevation,$.distanceTarget=$.distance;let j=K.minDistance!=null?K.minDistance:3,W=typeof K.maxDistance==="function"?K.maxDistance:()=>K.maxDistance!=null?K.maxDistance:55,Y=K.zoomSpeed!=null?K.zoomSpeed:0.012,A=K.zoomDistanceScale!=null?K.zoomDistanceScale:0,N=K.damping!=null?K.damping:0.12,z=K.distanceDamping!=null?K.distanceDamping:N,B=K.onPick,v=K.pickThreshold!=null?K.pickThreshold:6,f=Math.PI/2-0.05;function y(){q.position.set($.target.x+$.distance*Math.cos($.elevation)*Math.sin($.azimuth),$.target.y+$.distance*Math.sin($.elevation),$.target.z+$.distance*Math.cos($.elevation)*Math.cos($.azimuth)),q.lookAt($.target)}y();let w=!1,g=0,M=0,D=0;J.addEventListener("mousedown",(Q)=>{w=!0,$.interacting=!0,g=0,M=Q.clientX,D=Q.clientY}),window.addEventListener("mousemove",(Q)=>{if(!w)return;let H=Q.clientX-M,P=Q.clientY-D;if(H||P)$.onInput?.();g+=Math.abs(H)+Math.abs(P),$.azimuthTarget-=H*0.005,$.elevationTarget+=P*0.005,$.elevationTarget=l($.elevationTarget,-f,f),M=Q.clientX,D=Q.clientY}),window.addEventListener("mouseup",(Q)=>{if(w&&B&&g<v)B(Q.clientX,Q.clientY);w=!1,$.interacting=!1}),window.addEventListener("mouseleave",()=>{w=!1,$.interacting=!1}),J.addEventListener("wheel",(Q)=>{$.onInput?.(),$.distanceTarget+=Q.deltaY*Y*(1+$.distance*A),$.distanceTarget=l($.distanceTarget,j,W()),Q.preventDefault()},{passive:!1});let V=null,U=null,k=null,S=0;return J.addEventListener("touchstart",(Q)=>{if($.interacting=Q.touches.length>0,Q.touches.length===1)V={x:Q.touches[0].clientX,y:Q.touches[0].clientY},k={x:Q.touches[0].clientX,y:Q.touches[0].clientY},S=0;else if(Q.touches.length===2){let H=Q.touches[0].clientX-Q.touches[1].clientX,P=Q.touches[0].clientY-Q.touches[1].clientY;U=Math.hypot(H,P),k=null}},{passive:!0}),J.addEventListener("touchmove",(Q)=>{if(Q.touches.length===1&&V){let H=Q.touches[0].clientX-V.x,P=Q.touches[0].clientY-V.y;if(H||P)$.onInput?.();S+=Math.abs(H)+Math.abs(P),$.azimuthTarget-=H*0.005,$.elevationTarget+=P*0.005,$.elevationTarget=l($.elevationTarget,-f,f),V={x:Q.touches[0].clientX,y:Q.touches[0].clientY},Q.preventDefault()}else if(Q.touches.length===2&&U){let H=Q.touches[0].clientX-Q.touches[1].clientX,P=Q.touches[0].clientY-Q.touches[1].clientY,E=Math.hypot(H,P);$.onInput?.(),$.distanceTarget*=U/E,$.distanceTarget=l($.distanceTarget,j,W()),U=E,Q.preventDefault()}},{passive:!1}),J.addEventListener("touchend",(Q)=>{if(Q.touches.length===0&&B&&k&&S<10)B(k.x,k.y);V=Q.touches.length===1?{x:Q.touches[0].clientX,y:Q.touches[0].clientY}:null,U=null,k=null,$.interacting=Q.touches.length>0}),J.addEventListener("touchcancel",()=>{V=null,U=null,k=null,S=0,$.interacting=!1}),$.pose=()=>({target:$.target.clone(),azimuth:$.azimuth,azimuthTarget:$.azimuthTarget,elevation:$.elevation,elevationTarget:$.elevationTarget,distance:$.distance,distanceTarget:$.distanceTarget}),$.setPose=(Q)=>{$.target.copy(Q.target),$.azimuth=Q.azimuth,$.azimuthTarget=Q.azimuthTarget,$.elevation=Q.elevation,$.elevationTarget=Q.elevationTarget,$.distance=Q.distance,$.distanceTarget=Q.distanceTarget},$.maxDistance=W,$.update=function(Q=0.016666666666666666){if($.distanceTarget=l($.distanceTarget,j,W()),Q>0){let H=Z(N,Q),P=Z(z,Q);$.azimuth+=($.azimuthTarget-$.azimuth)*H,$.elevation+=($.elevationTarget-$.elevation)*H,$.distance+=($.distanceTarget-$.distance)*P}y()},$}function T(q){let J=q.renderer,K=q.composer||null,$=q.bloomPass||null,j=q.fxaaPass||null,W=Boolean(globalThis.taQa),Y=q.shadowLight||null,A=Math.min(window.devicePixelRatio||1,2),N=[A,Math.min(A,1.5),Math.min(A,1.25),Math.min(A,1)],z=[2048,2048,1024,512],B=1,v=18,f=24,y=1500,w=0.75,g=performance.now()+y,M=0,D=16,V=0,U=0,k=0,S=6,Q=-1/0,H=12000,P=600,E=q.getSize?q.getSize():{width:window.innerWidth,height:window.innerHeight},p=A,d=E.width,r=E.height;function Y2(){let u=N[M],{width:o,height:m}=q.getSize?q.getSize():{width:window.innerWidth,height:window.innerHeight},$2=u!==p,h=o!==d||m!==r;if($2){if(J.setPixelRatio(u),K)K.setPixelRatio(u)}if(h){if(J.setSize(o,m),K)K.setSize(o,m)}if(($2||h)&&j&&typeof j.setSize==="function"&&!K)j.setSize(o*u,m*u);if(p=u,d=o,r=m,$)$.enabled=M<2;if(Y&&Y.shadow&&Y.shadow.mapSize.x!==z[M]){if(Y.shadow.mapSize.set(z[M],z[M]),Y.shadow.map)Y.shadow.map.dispose(),Y.shadow.map=null}}return{frame(u,o=!1){if(W)return;if(!(u>0)||u>B)return;let m=performance.now();if(o||m<g){D=16,k=0,U=0;return}if(D=D*0.95+u*1000*0.05,m<V)return;if(D>f&&M<3){if(k+=u,U=0,k>w){if(m-Q<H)S=Math.min(S*4,P);M++,Y2(),V=m+4000,k=0}return}if(k=0,D<v&&M>0){if(U+=u,U>S)M--,Y2(),Q=m,V=m+4000,U=0}else U=0},setShadowLight(u){Y=u||null,Y2()},get tier(){return M}}}function b(q){if(q.altKey||q.ctrlKey||q.metaKey)return!0;let J=q.target;return!!(J&&J.closest&&J.closest("input, select, textarea, [contenteditable], dialog[open]"))}function x(q,J){J=J||{};let K=J.rotateStep!=null?J.rotateStep:0.08,$=J.elevateStep!=null?J.elevateStep:0.06,j=J.minDistance!=null?J.minDistance:1.5,W=typeof J.maxDistance==="function"?J.maxDistance:()=>J.maxDistance!=null?J.maxDistance:100,Y=Math.PI/2-0.05;window.addEventListener("keydown",(A)=>{if(b(A)||J.enabled?.()===!1)return;let N=!0;switch(A.key){case"ArrowLeft":q.azimuthTarget+=K;break;case"ArrowRight":q.azimuthTarget-=K;break;case"ArrowUp":q.elevationTarget=l(q.elevationTarget+$,-Y,Y);break;case"ArrowDown":q.elevationTarget=l(q.elevationTarget-$,-Y,Y);break;case"+":case"=":q.distanceTarget=l(q.distanceTarget*0.9,j,W());break;case"-":case"_":q.distanceTarget=l(q.distanceTarget*1.12,j,W());break;default:N=!1}if(N)q.onInput?.(),A.preventDefault()})}let R,c=null,n=new WeakMap;function N2(q,J,K,$,j,W=1){if(!R)R=new X.Vector3;let Y=n.get(J);if(!Y)Y={vis:null,x:NaN,y:NaN,op:null},n.set(J,Y);if(q.getWorldPosition(R),R.project(K),!j||R.z<-1||R.z>1||Math.abs(R.x)>1.1||Math.abs(R.y)>1.1){if(Y.vis!==!1)Y.vis=!1,Y.op=0,J.style.opacity=0,J.style.display="none";return}if(Y.vis!==!0)Y.vis=!0,J.style.display="";if(Y.op!==W)Y.op=W,J.style.opacity=W;let A=Math.round((R.x*0.5+0.5)*(c?c.width:window.innerWidth)*2)/2,N=Math.round(((R.y*-0.5+0.5)*(c?c.height:window.innerHeight)+$)*2)/2;if(Y.x!==A||Y.y!==N)Y.x=A,Y.y=N,J.style.transform="translate(-50%, -50%) translate("+A+"px, "+N+"px)"}let Z2=null;function O2(q,J){let K=document.getElementById("loader");if(Z2)Z2();if(!K||K.classList.contains("loader-failed"))return null;let $=K.querySelector(".loader-text"),j=K.querySelector(".loader-bar"),W=$?$.textContent:"";if(K.classList.add("loader-failed"),K.removeAttribute("aria-hidden"),K.setAttribute("role","alert"),$)$.textContent=q;if(j)j.hidden=!0;let Y=null;if(J&&J.reload&&$&&$.parentNode)Y=document.createElement("button"),Y.type="button",Y.className="scene-nav-btn",Y.textContent="Reload",Y.addEventListener("click",()=>location.reload()),$.parentNode.appendChild(Y);let A=!0,N=()=>{if(!A)return;if(A=!1,Z2===N)Z2=null;if(Y)Y.remove();if($)$.textContent=W;if(j)j.hidden=!1;if(K.setAttribute("role","status"),K.classList.remove("loader-failed"),K.classList.contains("hidden"))K.setAttribute("aria-hidden","true")};if(J&&J.passing)Z2=N;return N}function j2(q){if(O2("This device cannot run the 3D view. You can still read every explanation, fact and guide here."),q)console.error(q)}function i2(q){let J=null,K=null;q.addEventListener("webglcontextlost",()=>{clearTimeout(J),J=setTimeout(()=>{K=O2("The 3D view stopped. Reload the page to start it again.",{reload:!0})},3000)}),q.addEventListener("webglcontextrestored",()=>{if(clearTimeout(J),K)K();K=null})}function H2(q){let J=null;try{J=new X.WebGLRenderer({failIfMajorPerformanceCaveat:!1,powerPreference:"high-performance",preserveDrawingBuffer:Boolean(globalThis.taQa),...q||{}})}catch(K){return j2(K),null}if(!J.getContext())return j2(Error("WebGL context unavailable")),null;return i2(J.domElement),J}function d2(q){q=q||{};let J=document.getElementById(q.containerId||"canvas-container"),K=()=>({width:q.sizeToContainer?Math.max(1,J.clientWidth):window.innerWidth,height:q.sizeToContainer?Math.max(1,J.clientHeight):window.innerHeight}),$=K(),j=new X.Scene;j.background=new X.Color(q.background!=null?q.background:329744);let W=new X.PerspectiveCamera(q.fov!=null?q.fov:45,$.width/$.height,q.near!=null?q.near:0.1,q.far!=null?q.far:2000),Y=H2({alpha:!1,antialias:!1});if(!Y)return null;if(Y.setSize($.width,$.height),Y.setPixelRatio(Math.min(window.devicePixelRatio||1,2)),q.shadowMap)Y.shadowMap.enabled=!0,Y.shadowMap.type=q.shadowMapType??X.PCFShadowMap;if(Y.outputColorSpace=X.SRGBColorSpace,Y.toneMapping=X.ACESFilmicToneMapping,Y.toneMappingExposure=1.1,q.canvasLabel){let U=document.getElementById(q.canvasDescriptionId);if(!U)throw Error("createScene requires canvasDescriptionId to reference a text equivalent");Y.domElement.setAttribute("tabindex","0"),Y.domElement.setAttribute("role","img"),Y.domElement.setAttribute("aria-label",q.canvasLabel),Y.domElement.setAttribute("aria-describedby",U.id)}else Y.domElement.setAttribute("aria-hidden","true");J.appendChild(Y.domElement);let A=p2(),N=null,z=null,B=null;if(q.composer!==!1)try{N=new A2(Y),N.addPass(new z2(j,W));let U=q.bloom||{};z=new a(new X.Vector2($.width,$.height),U.strength!=null?U.strength:0.55,U.radius!=null?U.radius:0.4,U.threshold!=null?U.threshold:1.35*Math.PI);let k=z.setSize.bind(z),S=$.width,Q=$.height;z.setSize=(H,P)=>{let E=Math.max(1,N._pixelRatio||1),p=Math.max(1,Math.round(H/E)),d=Math.max(1,Math.round(P/E));if(p===S&&d===Q)return;return S=p,Q=d,k(p,d)},N.addPass(z),N.addPass(new v2),B=new k2,N.addPass(B)}catch(U){console.warn("Post-processing unavailable, falling back to direct render.",U),N=null}let v={width:$.width,height:$.height};c=v;let f=T({getSize:()=>v,bloomPass:z,composer:N,fxaaPass:B,renderer:Y,shadowLight:q.shadowLight||null});function y(){let{width:U,height:k}=K();if(U===v.width&&(q.sizeToContainer?k===v.height:Math.abs(k-v.height)<120))return;if(v.width=U,v.height=k,W.aspect=U/k,W.updateProjectionMatrix(),Y.setSize(U,k),N)N.setSize(U,k)}let w=!1,g=()=>{w=!0};if(window.addEventListener("resize",g),q.sizeToContainer)new ResizeObserver(g).observe(J);function M(){if(w){if(w=!1,y(),q.onResize)q.onResize()}if(N)N.render();else Y.render(j,W)}function D(U=j){if(typeof Y.compileAsync!=="function")return Promise.resolve();let k=Y.getRenderTarget(),S;try{if(N)Y.setRenderTarget(N.readBuffer);S=Y.compileAsync(U,W,j)}catch(Q){return Promise.reject(Q)}finally{Y.setRenderTarget(k)}return Promise.resolve(S)}let V={accessibility:A,bloomPass:z,camera:W,compile:D,composer:N,fxaaPass:B,quality:f,render:M,renderer:Y,resize:y,scene:j};if(/[?&]diag=1\b/.test(window.location.search))n2(V);return V}function n2(q){let J=q.renderer,K=J.domElement,$=[],j=performance.now(),W=()=>+((performance.now()-j)/1000).toFixed(2),Y=document.createElement("div");Y.style.cssText="position:fixed;z-index:9999;left:8px;bottom:8px;max-width:min(460px,calc(100vw - 16px));max-height:42vh;overflow:auto;padding:8px 10px;background:rgba(3,6,12,0.92);border:1px solid rgba(120,220,255,0.35);color:#cfe9ff;font:10px/1.45 'Fragment Mono',monospace;white-space:pre;pointer-events:auto",document.body.appendChild(Y);let A=0,N=0,z=q.quality.tier,B=K.width,v=K.height;function f(M,D){$.push({t:W(),kind:M,...D}),Y.textContent="RENDER DIAG · "+$.length+` events · D dumps JSON · C clears
`+$.slice(-14).reverse().map((V)=>V.t.toFixed(2)+"s  "+V.kind+"  "+Object.entries(V).filter(([U])=>U!=="t"&&U!=="kind").map(([U,k])=>U+"="+k).join(" ")).join(`
`)}let y=J.setSize.bind(J);J.setSize=function(M,D,V){return f("renderer.setSize",{w:M,h:D,pr:+J.getPixelRatio().toFixed(2)}),y(M,D,V)};let w=J.setPixelRatio.bind(J);if(J.setPixelRatio=function(M){return f("setPixelRatio",{pr:+M.toFixed(2)}),w(M)},q.composer){let M=q.composer.setSize.bind(q.composer);q.composer.setSize=function(D,V){return f("composer.setSize",{w:D,h:V}),M(D,V)}}f("start",{dpr:window.devicePixelRatio||1,canvas:K.width+"x"+K.height,bloom:q.bloomPass?q.bloomPass.enabled:"none"});let g=performance.now();(function M(){requestAnimationFrame(M);let D=performance.now(),V=D-g;if(g=D,N++,V>45&&V<1000)f("long frame",{ms:+V.toFixed(1),tier:q.quality.tier});if(V>A&&V<1000)A=V;if(q.quality.tier!==z)f("QUALITY TIER",{from:z,to:q.quality.tier,bloom:q.bloomPass?q.bloomPass.enabled:"none"}),z=q.quality.tier;if(K.width!==B||K.height!==v)f("CANVAS RESIZED",{from:B+"x"+v,to:K.width+"x"+K.height}),B=K.width,v=K.height})(),window.addEventListener("keydown",(M)=>{if(M.key==="d"||M.key==="D"){let D=JSON.stringify({userAgent:navigator.userAgent,dpr:window.devicePixelRatio,viewport:window.innerWidth+"x"+window.innerHeight,canvas:K.width+"x"+K.height,frames:N,worstFrameMs:+A.toFixed(1),tier:q.quality.tier,events:$},null,1);if(console.log(D),navigator.clipboard)navigator.clipboard.writeText(D);f("dumped",{events:$.length,toClipboard:!!navigator.clipboard})}if(M.key==="c"||M.key==="C")$.length=0,A=0,f("cleared",{})}),window.__diag={events:$,setup:q}}let o2='<path d="M2 1 L10 6 L2 11 Z"/>',s2='<path d="M2 1 L4.5 1 L4.5 11 L2 11 Z M7.5 1 L10 1 L10 11 L7.5 11 Z"/>';function t2(q,J,K){function $(){J.innerHTML=K.playing?s2:o2,q.setAttribute("aria-label",K.playing?"Pause simulation":"Play simulation")}return w2.addEventListener("change",()=>{if(w2.matches)K.playing=!1,$()}),q.addEventListener("click",()=>{K.playing=!K.playing,$()}),$(),$}function a2(q,J){let K=!1,$=document.getElementById("loader"),j=$?$.querySelector(".loader-bar"):null,W=j?j.querySelector(".loader-bar-fill"):null,Y=0;function A(z,B){if(!j||!(B>0))return;if(Y=Math.max(Y,l(z/B,0,1)),j.setAttribute("aria-valuenow",String(Math.round(Y*100))),W)W.style.transform="scaleX("+Y.toFixed(3)+")"}function N(){if(K)return;if(K=!0,A(1,1),$){if($.classList.add("hidden"),!$.classList.contains("loader-failed"))$.setAttribute("aria-hidden","true")}}if(q)q.onLoad=N,q.onProgress=(z,B,v)=>A(B,v);return window.setTimeout(N,J!=null?J:5000),N.progress=A,N}function r2(q,J){J=J||{};let K=J.turnStep!=null?J.turnStep:0.35,$=J.zoomFactor!=null?J.zoomFactor:0.8,j=J.minDistance!=null?J.minDistance:1.5,W=typeof J.maxDistance==="function"?J.maxDistance:()=>J.maxDistance!=null?J.maxDistance:100,Y=document.createElement("div");Y.className="view-pad",Y.setAttribute("role","group"),Y.setAttribute("aria-label",J.label||"View controls");let A={left:'<path d="M14.5 6.5 9 12l5.5 5.5"/>',right:'<path d="M9.5 6.5 15 12l-5.5 5.5"/>',in:'<path d="M12 6.5v11M6.5 12h11"/>',out:'<path d="M6.5 12h11"/>',recenter:'<circle cx="12" cy="12" r="4.5"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3"/>'};function N(B,v,f,y){let w=document.createElement("button");return w.type="button",w.className="view-pad-btn "+B,w.setAttribute("aria-label",f),w.innerHTML='<svg class="ui-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+A[v]+"</svg>",w.addEventListener("click",()=>{if(y!==J.onRecenter)q.onInput?.();y()}),Y.appendChild(w),w}N("view-pad-left","left","Turn left",()=>{q.azimuthTarget+=K}),N("view-pad-right","right","Turn right",()=>{q.azimuthTarget-=K}),N("view-pad-in","in","Zoom in",()=>{q.distanceTarget=l(q.distanceTarget*$,j,W())}),N("view-pad-out","out","Zoom out",()=>{q.distanceTarget=l(q.distanceTarget/$,j,W())});let z=null;if(J.onRecenter)z=N("view-pad-recenter","recenter","Recenter the view",J.onRecenter),z.hidden=!0;return(J.parent||document.body).appendChild(Y),{element:Y,setRecenter(B,v){if(!z)return;if(B)z.setAttribute("aria-label",B);z.hidden=!v,Y.classList.toggle("has-recenter",!!v)}}}return{bindCameraKeys:x,createFrameLoop:b0,buildNav:w0,clamp:l,createAurora:L,createLoader:a2,createOrbitControls:C,createQualityGovernor:T,createRenderer:H2,createScene:d2,createStarfield:(q)=>y2(X,q,_(537)),createSun:O,createViewPad:r2,damp:Z,failWebGL:j2,GLSL_NOISE:F,glowShell:I,ignoresSceneKeys:b,initMobileHints:H0,initMobileInfoPanels:S0,initSceneAccessibility:p2,get prefersReducedMotion(){return w2.matches},projectToScreen:N2,revealRailButton:P0,seededRandom:_,setText:R0,showSceneNotice:O2,wirePlayPause:t2}}();window.SPACE=x0;window.THREE=X;export{X as THREE,x0 as SPACE};
