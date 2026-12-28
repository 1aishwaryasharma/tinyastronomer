import{createFrameLoop as z0,buildNav as b0,clamp as c,initMobileHints as f0,initMobileInfoPanels as w0,initSceneAccessibility as l2,reducedMotion as b2,revealRailButton as H0,setText as S0}from"./chrome.js?v=20261212-4";import*as F from"three";function a2(Z){let Q=[],N=[],X=[],I=[],j=40;function B(f,b,E){f.normalize(),b.addScaledVector(f,-f.dot(b)).setLength(E);for(let d=0;d<=40;d++){let p=Q.length/3;for(let Z2 of[0,1])Q.push(f.x,f.y,f.z),N.push(b.x,b.y,b.z),X.push(d/40,Z2);if(d<40)I.push(p,p+1,p+2,p+2,p+1,p+3)}}let C=Z.Vector3;B(new C(0.6,0.67,-0.45),new C(-0.75,0.65,0.1),0.16),B(new C(-0.77,0.49,0.42),new C(-0.16,-0.78,0.57),0.105);for(let f=0;f<18;f++){let b=f*Math.PI*(3-Math.sqrt(5)),E=new C().setFromSphericalCoords(1,Math.acos((f-8.5)/9),b);B(E,new C(Math.cos(b),Math.sin(3*b),-Math.sin(b)),0.065+0.03*Math.cos(f))}let g=new Z.BufferGeometry;return g.setAttribute("position",new Z.Float32BufferAttribute(Q,3)),g.setAttribute("sweep",new Z.Float32BufferAttribute(N,3)),g.setAttribute("uv",new Z.Float32BufferAttribute(X,2)),g.setIndex(I),g.boundingSphere=new Z.Sphere(new C,1.35),g}function P2(Z,Q,N,X){let I={uniforms:N,transparent:!0,depthWrite:!1,blending:Z.AdditiveBlending},j=new Z.Mesh(new Z.SphereGeometry(1.5,96,64),new Z.ShaderMaterial({...I,side:Z.BackSide,vertexShader:`
      varying vec3 vPos, vRay;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vPos = position;
        vRay = mv.xyz * mat3(modelViewMatrix);
        gl_Position = projectionMatrix * mv;
      }`,fragmentShader:X+`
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
      }`})),B=new Z.Mesh(a2(Z),new Z.ShaderMaterial({...I,side:Z.DoubleSide,forceSinglePass:!0,vertexShader:`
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
      }`}));return j.add(B),j.scale.setScalar(Q),j}function r2(Z,Q){Q.setDrawRange(0,0),new Z.FileLoader().setResponseType("arraybuffer").load("/assets/stars/field.bin",(N)=>{let X=new DataView(N),I=X.byteLength/6;if(!Number.isInteger(I))return;let j=new Float32Array(I*3),B=new Float32Array(I*2);for(let C=0;C<I;C++){let g=C*6,f=X.getUint16(g,!0)*(2*Math.PI/65536),b=(X.getUint16(g+2,!0)/65535-0.5)*Math.PI;j[C*3]=Math.cos(b)*Math.cos(f),j[C*3+1]=Math.sin(b),j[C*3+2]=-Math.cos(b)*Math.sin(f),B[C*2]=X.getInt8(g+4)/20,B[C*2+1]=X.getUint8(g+5)/64-0.5}Q.setAttribute("position",new Z.BufferAttribute(j,3)),Q.setAttribute("photometry",new Z.BufferAttribute(B,2)),Q.setDrawRange(0,I)})}function e2(Z,Q,N){let X=new Z.TextureLoader().load("/assets/stars/milky-way.webp");X.wrapS=Z.RepeatWrapping;let I=new Uint8Array(65536);for(let C=0;C<I.length;C++)I[C]=255*N()**6;let j=new Z.DataTexture(I,256,256,Z.RedFormat);j.wrapS=j.wrapT=Z.RepeatWrapping,j.generateMipmaps=!0,j.minFilter=Z.LinearMipmapLinearFilter,j.magFilter=Z.LinearFilter,j.needsUpdate=!0;let B=new Z.Mesh(new Z.SphereGeometry(1,64,32),new Z.ShaderMaterial({side:Z.BackSide,transparent:!0,depthWrite:!1,blending:Z.AdditiveBlending,uniforms:{light:{value:X},grain:{value:j},uExposure:Q},vertexShader:`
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
      }`}));return B.frustumCulled=!1,B.renderOrder=-1,B}function R2(Z,Q,N){let X={value:1},I={value:1},j=new Z.BufferGeometry,B=new Z.Points(j,new Z.ShaderMaterial({uniforms:{uExposure:X,uScale:I},transparent:!0,depthWrite:!1,blending:Z.AdditiveBlending,vertexShader:`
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
      }`}));B.name="Stars",B.frustumCulled=!1,B.renderOrder=-2,B.rotation.x=-Z.MathUtils.degToRad(23.4392911),B.add(e2(Z,X,N)),r2(Z,j);let C=new Z.Vector3,g=new Z.Vector3;return B.onBeforeRender=(f,b,E)=>{I.value=f.getPixelRatio(),C.set(0,0,0).unproject(E).sub(E.position).normalize(),g.subVectors(Q.position,Q.isDirectionalLight?Q.target.position:E.position).normalize();let d=Q.visible?Z.MathUtils.smoothstep(C.dot(g),0.42,0.99):0;X.value=1-0.7*d},{points:B}}import{HalfFloatType as Q0,NoBlending as I0,Timer as _0,Vector2 as T2,WebGLRenderTarget as F0}from"three";var e={name:"CopyShader",uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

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


		}`};import{ShaderMaterial as g2,UniformsUtils as Y0}from"three";import{BufferGeometry as Z0,Float32BufferAttribute as x2,OrthographicCamera as $0,Mesh as q0}from"three";class i{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error("THREE.Pass: .render() must be implemented in derived pass.")}dispose(){}}var J0=new $0(-1,1,1,-1,0,1);class y2 extends Z0{constructor(){super();this.setAttribute("position",new x2([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute("uv",new x2([0,2,0,0,2,0],2))}}var K0=new y2;class t{constructor(Z){this._mesh=new q0(K0,Z)}dispose(){this._mesh.geometry.dispose()}render(Z){Z.render(this._mesh,J0)}get material(){return this._mesh.material}set material(Z){this._mesh.material=Z}}class q2 extends i{constructor(Z,Q="tDiffuse"){super();if(this.textureID=Q,this.uniforms=null,this.material=null,Z instanceof g2)this.uniforms=Z.uniforms,this.material=Z;else if(Z)this.uniforms=Y0.clone(Z.uniforms),this.material=new g2({name:Z.name!==void 0?Z.name:"unspecified",defines:Object.assign({},Z.defines),uniforms:this.uniforms,vertexShader:Z.vertexShader,fragmentShader:Z.fragmentShader});this._fsQuad=new t(this.material)}render(Z,Q,N){if(this.uniforms[this.textureID])this.uniforms[this.textureID].value=N.texture;if(this._fsQuad.material=this.material,this.renderToScreen)Z.setRenderTarget(null),this._fsQuad.render(Z);else{if(Z.setRenderTarget(Q),this.clear)Z.clear(Z.autoClearColor,Z.autoClearDepth,Z.autoClearStencil);this._fsQuad.render(Z)}}dispose(){this.material.dispose(),this._fsQuad.dispose()}}class X2 extends i{constructor(Z,Q){super();this.scene=Z,this.camera=Q,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(Z,Q,N){let X=Z.getContext(),I=Z.state;I.buffers.color.setMask(!1),I.buffers.depth.setMask(!1),I.buffers.color.setLocked(!0),I.buffers.depth.setLocked(!0);let j,B;if(this.inverse)j=0,B=1;else j=1,B=0;if(I.buffers.stencil.setTest(!0),I.buffers.stencil.setOp(X.REPLACE,X.REPLACE,X.REPLACE),I.buffers.stencil.setFunc(X.ALWAYS,j,4294967295),I.buffers.stencil.setClear(B),I.buffers.stencil.setLocked(!0),Z.setRenderTarget(N),this.clear)Z.clear();if(Z.render(this.scene,this.camera),Z.setRenderTarget(Q),this.clear)Z.clear();Z.render(this.scene,this.camera),I.buffers.color.setLocked(!1),I.buffers.depth.setLocked(!1),I.buffers.color.setMask(!0),I.buffers.depth.setMask(!0),I.buffers.stencil.setLocked(!1),I.buffers.stencil.setFunc(X.EQUAL,1,4294967295),I.buffers.stencil.setOp(X.KEEP,X.KEEP,X.KEEP),I.buffers.stencil.setLocked(!0)}}class D2 extends i{constructor(){super();this.needsSwap=!1}render(Z){Z.state.buffers.stencil.setLocked(!1),Z.state.buffers.stencil.setTest(!1)}}class B2{constructor(Z,Q){if(this.renderer=Z,this._pixelRatio=Z.getPixelRatio(),Q===void 0){let N=Z.getSize(new T2);this._width=N.width,this._height=N.height,Q=new F0(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:Q0}),Q.texture.name="EffectComposer.rt1"}else this._width=Q.width,this._height=Q.height;this.renderTarget1=Q,this.renderTarget2=Q.clone(),this.renderTarget2.texture.name="EffectComposer.rt2",this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new q2(e),this.copyPass.material.blending=I0,this.timer=new _0}swapBuffers(){let Z=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=Z}addPass(Z){this.passes.push(Z),Z.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(Z,Q){this.passes.splice(Q,0,Z),Z.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(Z){let Q=this.passes.indexOf(Z);if(Q!==-1)this.passes.splice(Q,1)}isLastEnabledPass(Z){for(let Q=Z+1;Q<this.passes.length;Q++)if(this.passes[Q].enabled)return!1;return!0}render(Z){if(this.timer.update(),Z===void 0)Z=this.timer.getDelta();let Q=this.renderer.getRenderTarget(),N=!1;for(let X=0,I=this.passes.length;X<I;X++){let j=this.passes[X];if(j.enabled===!1)continue;if(j.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(X),j.render(this.renderer,this.writeBuffer,this.readBuffer,Z,N),j.needsSwap){if(N){let B=this.renderer.getContext(),C=this.renderer.state.buffers.stencil;C.setFunc(B.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,Z),C.setFunc(B.EQUAL,1,4294967295)}this.swapBuffers()}if(X2!==void 0){if(j instanceof X2)N=!0;else if(j instanceof D2)N=!1}}this.renderer.setRenderTarget(Q)}reset(Z){if(Z===void 0){let Q=this.renderer.getSize(new T2);this._pixelRatio=this.renderer.getPixelRatio(),this._width=Q.width,this._height=Q.height,Z=this.renderTarget1.clone(),Z.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=Z,this.renderTarget2=Z.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(Z,Q){this._width=Z,this._height=Q;let N=this._width*this._pixelRatio,X=this._height*this._pixelRatio;this.renderTarget1.setSize(N,X),this.renderTarget2.setSize(N,X);for(let I=0;I<this.passes.length;I++)this.passes[I].setSize(N,X)}setPixelRatio(Z){this._pixelRatio=Z,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}}import{Vector2 as X0}from"three";var E2={name:"FXAAShader",uniforms:{tDiffuse:{value:null},resolution:{value:new X0(0.0009765625,0.001953125)}},vertexShader:`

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

		}`};class L2 extends q2{constructor(){super(E2)}setSize(Z,Q){this.material.uniforms.resolution.value.set(1/Z,1/Q)}}import{ColorManagement as G0,RawShaderMaterial as N0,UniformsUtils as j0,LinearToneMapping as O0,ReinhardToneMapping as C0,CineonToneMapping as U0,AgXToneMapping as V0,ACESFilmicToneMapping as W0,NeutralToneMapping as M0,CustomToneMapping as D0,SRGBTransfer as B0}from"three";var J2={name:"OutputShader",uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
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

		}`};class A2 extends i{constructor(){super();this.isOutputPass=!0,this.uniforms=j0.clone(J2.uniforms),this.material=new N0({name:J2.name,uniforms:this.uniforms,vertexShader:J2.vertexShader,fragmentShader:J2.fragmentShader}),this._fsQuad=new t(this.material),this._outputColorSpace=null,this._toneMapping=null}render(Z,Q,N){if(this.uniforms.tDiffuse.value=N.texture,this.uniforms.toneMappingExposure.value=Z.toneMappingExposure,this._outputColorSpace!==Z.outputColorSpace||this._toneMapping!==Z.toneMapping){if(this._outputColorSpace=Z.outputColorSpace,this._toneMapping=Z.toneMapping,this.material.defines={},G0.getTransfer(this._outputColorSpace)===B0)this.material.defines.SRGB_TRANSFER="";if(this._toneMapping===O0)this.material.defines.LINEAR_TONE_MAPPING="";else if(this._toneMapping===C0)this.material.defines.REINHARD_TONE_MAPPING="";else if(this._toneMapping===U0)this.material.defines.CINEON_TONE_MAPPING="";else if(this._toneMapping===W0)this.material.defines.ACES_FILMIC_TONE_MAPPING="";else if(this._toneMapping===V0)this.material.defines.AGX_TONE_MAPPING="";else if(this._toneMapping===M0)this.material.defines.NEUTRAL_TONE_MAPPING="";else if(this._toneMapping===D0)this.material.defines.CUSTOM_TONE_MAPPING="";this.material.needsUpdate=!0}if(this.renderToScreen===!0)Z.setRenderTarget(null),this._fsQuad.render(Z);else{if(Z.setRenderTarget(Q),this.clear)Z.clear(Z.autoClearColor,Z.autoClearDepth,Z.autoClearStencil);this._fsQuad.render(Z)}}dispose(){this.material.dispose(),this._fsQuad.dispose()}}import{Color as L0}from"three";class v2 extends i{constructor(Z,Q,N=null,X=null,I=null){super();this.scene=Z,this.camera=Q,this.overrideMaterial=N,this.clearColor=X,this.clearAlpha=I,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this.isRenderPass=!0,this._oldClearColor=new L0}render(Z,Q,N){let X=Z.autoClear;Z.autoClear=!1;let I,j;if(this.overrideMaterial!==null)j=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial;if(this.clearColor!==null)Z.getClearColor(this._oldClearColor),Z.setClearColor(this.clearColor,Z.getClearAlpha());if(this.clearAlpha!==null)I=Z.getClearAlpha(),Z.setClearAlpha(this.clearAlpha);if(this.clearDepth==!0)Z.clearDepth();if(Z.setRenderTarget(this.renderToScreen?null:N),this.clear===!0)Z.clear(Z.autoClearColor,Z.autoClearDepth,Z.autoClearStencil);if(Z.render(this.scene,this.camera),this.clearColor!==null)Z.setClearColor(this._oldClearColor);if(this.clearAlpha!==null)Z.setClearAlpha(I);if(this.overrideMaterial!==null)this.scene.overrideMaterial=j;Z.autoClear=X}}import{AdditiveBlending as v0,Color as h2,HalfFloatType as k2,MeshBasicMaterial as k0,ShaderMaterial as G2,UniformsUtils as m2,Vector2 as s,Vector3 as K2,WebGLRenderTarget as z2}from"three";import{Color as A0}from"three";var u2={name:"LuminosityHighPassShader",uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new A0(0)},defaultOpacity:{value:0}},vertexShader:`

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

		}`};class a extends i{constructor(Z,Q=1,N,X){super();this.strength=Q,this.radius=N,this.threshold=X,this.resolution=Z!==void 0?new s(Z.x,Z.y):new s(256,256),this.clearColor=new h2(0,0,0),this.needsSwap=!1,this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let I=Math.round(this.resolution.x/2),j=Math.round(this.resolution.y/2);this.renderTargetBright=new z2(I,j,{type:k2}),this.renderTargetBright.texture.name="UnrealBloomPass.bright",this.renderTargetBright.texture.generateMipmaps=!1;for(let f=0;f<this.nMips;f++){let b=new z2(I,j,{type:k2});b.texture.name="UnrealBloomPass.h"+f,b.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(b);let E=new z2(I,j,{type:k2});E.texture.name="UnrealBloomPass.v"+f,E.texture.generateMipmaps=!1,this.renderTargetsVertical.push(E),I=Math.round(I/2),j=Math.round(j/2)}let B=u2;this.highPassUniforms=m2.clone(B.uniforms),this.highPassUniforms.luminosityThreshold.value=X,this.highPassUniforms.smoothWidth.value=0.01,this.materialHighPassFilter=new G2({uniforms:this.highPassUniforms,vertexShader:B.vertexShader,fragmentShader:B.fragmentShader}),this.separableBlurMaterials=[];let C=[6,10,14,18,22];I=Math.round(this.resolution.x/2),j=Math.round(this.resolution.y/2);for(let f=0;f<this.nMips;f++)this.separableBlurMaterials.push(this._getSeparableBlurMaterial(C[f])),this.separableBlurMaterials[f].uniforms.invSize.value=new s(1/I,1/j),I=Math.round(I/2),j=Math.round(j/2);this.compositeMaterial=this._getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=Q,this.compositeMaterial.uniforms.bloomRadius.value=0.1;let g=[1,0.8,0.6,0.4,0.2];this.compositeMaterial.uniforms.bloomFactors.value=g,this.bloomTintColors=[new K2(1,1,1),new K2(1,1,1),new K2(1,1,1),new K2(1,1,1),new K2(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,this.copyUniforms=m2.clone(e.uniforms),this.blendMaterial=new G2({uniforms:this.copyUniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader,premultipliedAlpha:!0,blending:v0,depthTest:!1,depthWrite:!1,transparent:!0}),this._oldClearColor=new h2,this._oldClearAlpha=1,this._basic=new k0,this._fsQuad=new t(null)}dispose(){for(let Z=0;Z<this.renderTargetsHorizontal.length;Z++)this.renderTargetsHorizontal[Z].dispose();for(let Z=0;Z<this.renderTargetsVertical.length;Z++)this.renderTargetsVertical[Z].dispose();this.renderTargetBright.dispose();for(let Z=0;Z<this.separableBlurMaterials.length;Z++)this.separableBlurMaterials[Z].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this._basic.dispose(),this._fsQuad.dispose()}setSize(Z,Q){let N=Math.round(Z/2),X=Math.round(Q/2);this.renderTargetBright.setSize(N,X);for(let I=0;I<this.nMips;I++)this.renderTargetsHorizontal[I].setSize(N,X),this.renderTargetsVertical[I].setSize(N,X),this.separableBlurMaterials[I].uniforms.invSize.value=new s(1/N,1/X),N=Math.round(N/2),X=Math.round(X/2)}render(Z,Q,N,X,I){Z.getClearColor(this._oldClearColor),this._oldClearAlpha=Z.getClearAlpha();let j=Z.autoClear;if(Z.autoClear=!1,Z.setClearColor(this.clearColor,0),I)Z.state.buffers.stencil.setTest(!1);if(this.renderToScreen)this._fsQuad.material=this._basic,this._basic.map=N.texture,Z.setRenderTarget(null),Z.clear(),this._fsQuad.render(Z);this.highPassUniforms.tDiffuse.value=N.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this._fsQuad.material=this.materialHighPassFilter,Z.setRenderTarget(this.renderTargetBright),Z.clear(),this._fsQuad.render(Z);let B=this.renderTargetBright;for(let C=0;C<this.nMips;C++)this._fsQuad.material=this.separableBlurMaterials[C],this.separableBlurMaterials[C].uniforms.colorTexture.value=B.texture,this.separableBlurMaterials[C].uniforms.direction.value=a.BlurDirectionX,Z.setRenderTarget(this.renderTargetsHorizontal[C]),Z.clear(),this._fsQuad.render(Z),this.separableBlurMaterials[C].uniforms.colorTexture.value=this.renderTargetsHorizontal[C].texture,this.separableBlurMaterials[C].uniforms.direction.value=a.BlurDirectionY,Z.setRenderTarget(this.renderTargetsVertical[C]),Z.clear(),this._fsQuad.render(Z),B=this.renderTargetsVertical[C];if(this._fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,Z.setRenderTarget(this.renderTargetsHorizontal[0]),Z.clear(),this._fsQuad.render(Z),this._fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,I)Z.state.buffers.stencil.setTest(!0);if(this.renderToScreen)Z.setRenderTarget(null),this._fsQuad.render(Z);else Z.setRenderTarget(N),this._fsQuad.render(Z);Z.setClearColor(this._oldClearColor,this._oldClearAlpha),Z.autoClear=j}_getSeparableBlurMaterial(Z){let Q=[],N=Z/3;for(let X=0;X<Z;X++)Q.push(0.39894*Math.exp(-0.5*X*X/(N*N))/N);return new G2({defines:{KERNEL_RADIUS:Z},uniforms:{colorTexture:{value:null},invSize:{value:new s(0.5,0.5)},direction:{value:new s(0.5,0.5)},gaussianCoefficients:{value:Q}},vertexShader:`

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

				}`})}_getCompositeMaterial(Z){return new G2({defines:{NUM_MIPS:Z},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`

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

				}`})}}a.BlurDirectionX=new s(1,0);a.BlurDirectionY=new s(0,1);var P0=function(){function Z(q){let J=q>>>0;return()=>{return J=J*1664525+1013904223>>>0,J/4294967296}}let Q=`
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
`;function N(q,J,K){let $=(h)=>h-Math.floor(h/289)*289,U=(h)=>$((h*34+1)*h),M=(q+J+K)/3,Y=Math.floor(q+M),A=Math.floor(J+M),O=Math.floor(K+M),v=(Y+A+O)/6,D=q-Y+v,L=J-A+v,z=K-O+v,x=D>=L?1:0,w=L>=z?1:0,T=z>=D?1:0,W=Math.min(x,1-T),V=Math.min(w,1-x),G=Math.min(T,1-w),k=Math.max(x,1-T),H=Math.max(w,1-x),R=Math.max(T,1-w),y=[[D,L,z],[D-W+0.16666666666666666,L-V+0.16666666666666666,z-G+0.16666666666666666],[D-k+0.3333333333333333,L-H+0.3333333333333333,z-R+0.3333333333333333],[D-0.5,L-0.5,z-0.5]],_=$(Y),P=$(A),S=$(O),m=[0,W,k,1],n=[0,V,H,1],r=[0,G,R,1],Y2=0.142857142857,u=0.285714285714,o=-0.9285714285715,l=0.142857142857,$2=0;for(let h=0;h<4;h++){let w2=U(U(U(S+r[h])+P+n[h])+_+m[h]),j2=w2-49*Math.floor(w2*0.142857142857*0.142857142857),O2=Math.floor(j2*0.142857142857)*0.285714285714+-0.9285714285715,C2=Math.floor(j2-7*Math.floor(j2*0.142857142857))*0.285714285714+-0.9285714285715,H2=1-Math.abs(O2)-Math.abs(C2),S2=H2<=0?-1:0,Q2=O2+(Math.floor(O2)*2+1)*S2,I2=C2+(Math.floor(C2)*2+1)*S2,_2=H2,U2=1.79284291400159-0.85373472095314*(Q2*Q2+I2*I2+_2*_2);Q2*=U2,I2*=U2,_2*=U2;let[V2,W2,M2]=y[h],F2=Math.max(0.6-(V2*V2+W2*W2+M2*M2),0);F2*=F2,$2+=F2*F2*(Q2*V2+I2*W2+_2*M2)}return 42*$2}function X(q,J,K,$,U){return new F.Mesh(new F.SphereGeometry(q,64,64),new F.ShaderMaterial({transparent:!0,side:F.BackSide,blending:F.AdditiveBlending,depthWrite:!1,uniforms:{c:{value:new F.Color(J)},b:{value:K},e:{value:$},m:{value:U}},vertexShader:`
          varying vec3 vN;
          void main() { vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,fragmentShader:`
          varying vec3 vN; uniform vec3 c; uniform float b; uniform float e; uniform float m;
          void main() {
            float intensity = pow(max(b - dot(vN, vec3(0.0, 0.0, 1.0)), 0.0), e);
            gl_FragColor = vec4(c, 1.0) * intensity * m;
          }`}))}function I(q){let J=new F.Group,K={uOutputScale:{value:1},uTime:{value:0}},$=new F.Mesh(new F.SphereGeometry(q,128,96),new F.ShaderMaterial({uniforms:K,vertexShader:`
          varying vec3 vPos, vN, vView;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vPos = position;
            vN = normalMatrix * normal;
            vView = -mv.xyz;
            gl_Position = projectionMatrix * mv;
          }`,fragmentShader:Q+`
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
          }`})),U=X(q*1.014,16750407,0.7,2,0.65),M=P2(F,q,K,Q);return J.add($,U,M),{group:J,core:$,inner:U,corona:M,uniforms:K}}function j(q){let J={uIntensity:{value:1},uSunDir:{value:new F.Vector3(-1,0,0)}},K=80.65*Math.PI/180,$=72.68*Math.PI/180;J.uMagNorth={value:new F.Vector3(Math.cos(K)*Math.cos($),Math.sin(K),Math.cos(K)*Math.sin($)).normalize()};let U=0.4,M=0.072,Y=0.028,A=1.2,O=0.21,v=0.59,D=512,L=96,z=J.uMagNorth.value,x=new F.Vector3().crossVectors(z,new F.Vector3(0,0,1)).normalize(),w=new F.Vector3().crossVectors(z,x).normalize(),T=(H,R,y)=>{let _=0,P=0.5;for(let S=0;S<3;S++)_+=P*N(H,R,y),H*=2.02,R*=2.02,y*=2.02,P*=0.5;return _},W=new Uint8Array(D*L),V=new F.Vector3;for(let H=0;H<L;H++){let R=O+(H+0.5)/L*(v-O);for(let y=0;y<D;y++){let _=(y+0.5)/D*Math.PI*2-Math.PI;V.copy(z).multiplyScalar(Math.cos(R)).addScaledVector(x,Math.sin(R)*Math.cos(_)).addScaledVector(w,Math.sin(R)*Math.sin(_));let P=Y*N(V.x*3.2,V.y*3.2,V.z*3.2),S=Math.exp(-(((R-U-P)/M)**2)),m=0.5+0.5*Math.sin(_*16+T(V.x*4.6,V.y*4.6,V.z*4.6)*3);m=Math.max(m,0)**1.8;let n=0.62+0.38*T(V.x*6.2,V.y*6.2,V.z*6.2),r=S*(0.32+0.68*m)*n;W[H*D+y]=Math.round(Math.sqrt(Math.min(Math.max(r/A,0),1))*255)}}let G=new F.DataTexture(W,D,L,F.RedFormat);G.wrapS=F.RepeatWrapping,G.wrapT=F.ClampToEdgeWrapping,G.magFilter=F.LinearFilter,G.minFilter=F.LinearFilter,G.needsUpdate=!0,J.uPattern={value:G};let k=new F.Mesh(new F.SphereGeometry(q,64,48),new F.ShaderMaterial({uniforms:J,transparent:!0,depthWrite:!1,blending:F.AdditiveBlending,side:F.FrontSide,vertexShader:`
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
          }`}));return k.renderOrder=1,{mesh:k,uniforms:J}}function B(q,J,K){K=K||{};let $={target:K.target?K.target.clone():new F.Vector3(0,0,0),azimuth:K.azimuth!=null?K.azimuth:0.3,elevation:K.elevation!=null?K.elevation:0.2,distance:K.distance!=null?K.distance:11,onInput:K.onInput,interacting:!1};$.azimuthTarget=$.azimuth,$.elevationTarget=$.elevation,$.distanceTarget=$.distance;let U=K.minDistance!=null?K.minDistance:3,M=typeof K.maxDistance==="function"?K.maxDistance:()=>K.maxDistance!=null?K.maxDistance:55,Y=K.zoomSpeed!=null?K.zoomSpeed:0.012,A=K.zoomDistanceScale!=null?K.zoomDistanceScale:0,O=K.damping!=null?K.damping:0.12,v=K.distanceDamping!=null?K.distanceDamping:O,D=K.onPick,L=K.pickThreshold!=null?K.pickThreshold:6,z=Math.PI/2-0.05;function x(){q.position.set($.target.x+$.distance*Math.cos($.elevation)*Math.sin($.azimuth),$.target.y+$.distance*Math.sin($.elevation),$.target.z+$.distance*Math.cos($.elevation)*Math.cos($.azimuth)),q.lookAt($.target)}x();let w=!1,T=0,W=0,V=0;J.addEventListener("mousedown",(_)=>{w=!0,$.interacting=!0,T=0,W=_.clientX,V=_.clientY}),window.addEventListener("mousemove",(_)=>{if(!w)return;let P=_.clientX-W,S=_.clientY-V;if(P||S)$.onInput?.();T+=Math.abs(P)+Math.abs(S),$.azimuthTarget-=P*0.005,$.elevationTarget+=S*0.005,$.elevationTarget=c($.elevationTarget,-z,z),W=_.clientX,V=_.clientY}),window.addEventListener("mouseup",(_)=>{if(w&&D&&T<L)D(_.clientX,_.clientY);w=!1,$.interacting=!1}),window.addEventListener("mouseleave",()=>{w=!1,$.interacting=!1}),J.addEventListener("wheel",(_)=>{$.onInput?.(),$.distanceTarget+=_.deltaY*Y*(1+$.distance*A),$.distanceTarget=c($.distanceTarget,U,M()),_.preventDefault()},{passive:!1});let G=null,k=null,H=null,R=0;J.addEventListener("touchstart",(_)=>{if($.interacting=_.touches.length>0,_.touches.length===1)G={x:_.touches[0].clientX,y:_.touches[0].clientY},H={x:_.touches[0].clientX,y:_.touches[0].clientY},R=0;else if(_.touches.length===2){let P=_.touches[0].clientX-_.touches[1].clientX,S=_.touches[0].clientY-_.touches[1].clientY;k=Math.hypot(P,S),H=null}},{passive:!0}),J.addEventListener("touchmove",(_)=>{if(_.touches.length===1&&G){let P=_.touches[0].clientX-G.x,S=_.touches[0].clientY-G.y;if(P||S)$.onInput?.();R+=Math.abs(P)+Math.abs(S),$.azimuthTarget-=P*0.005,$.elevationTarget+=S*0.005,$.elevationTarget=c($.elevationTarget,-z,z),G={x:_.touches[0].clientX,y:_.touches[0].clientY},_.preventDefault()}else if(_.touches.length===2&&k){let P=_.touches[0].clientX-_.touches[1].clientX,S=_.touches[0].clientY-_.touches[1].clientY,m=Math.hypot(P,S);$.onInput?.(),$.distanceTarget*=k/m,$.distanceTarget=c($.distanceTarget,U,M()),k=m,_.preventDefault()}},{passive:!1}),J.addEventListener("touchend",(_)=>{if(_.touches.length===0&&D&&H&&R<10)D(H.x,H.y);G=_.touches.length===1?{x:_.touches[0].clientX,y:_.touches[0].clientY}:null,k=null,H=null,$.interacting=_.touches.length>0}),J.addEventListener("touchcancel",()=>{G=null,k=null,H=null,R=0,$.interacting=!1}),$.pose=()=>({target:$.target.clone(),azimuth:$.azimuth,azimuthTarget:$.azimuthTarget,elevation:$.elevation,elevationTarget:$.elevationTarget,distance:$.distance,distanceTarget:$.distanceTarget}),$.setPose=(_)=>{$.target.copy(_.target),$.azimuth=_.azimuth,$.azimuthTarget=_.azimuthTarget,$.elevation=_.elevation,$.elevationTarget=_.elevationTarget,$.distance=_.distance,$.distanceTarget=_.distanceTarget},$.maxDistance=M;let y=0;return $.update=function(_){let P=typeof performance<"u"?performance.now():0,S=1;if(_>0)S=Math.min(_,0.1)*60;else if(y&&P-y>1)S=Math.min((P-y)/1000,0.1)*60;y=P;let m=S===1?O:1-Math.pow(1-O,S),n=S===1?v:1-Math.pow(1-v,S);$.azimuth+=($.azimuthTarget-$.azimuth)*m,$.elevation+=($.elevationTarget-$.elevation)*m,$.distanceTarget=c($.distanceTarget,U,M()),$.distance+=($.distanceTarget-$.distance)*n,x()},$}function C(q){let J=q.renderer,K=q.composer||null,$=q.bloomPass||null,U=q.fxaaPass||null,M=Boolean(globalThis.taQa),Y=q.shadowLight||null,A=Math.min(window.devicePixelRatio||1,2),O=[A,Math.min(A,1.5),Math.min(A,1.25),Math.min(A,1)],v=[2048,2048,1024,512],D=1,L=18,z=24,x=1500,w=0.75,T=performance.now()+x,W=0,V=16,G=0,k=0,H=0,R=6,y=-1/0,_=12000,P=600,S=q.getSize?q.getSize():{width:window.innerWidth,height:window.innerHeight},m=A,n=S.width,r=S.height;function Y2(){let u=O[W],{width:o,height:l}=q.getSize?q.getSize():{width:window.innerWidth,height:window.innerHeight},$2=u!==m,h=o!==n||l!==r;if($2){if(J.setPixelRatio(u),K)K.setPixelRatio(u)}if(h){if(J.setSize(o,l),K)K.setSize(o,l)}if(($2||h)&&U&&typeof U.setSize==="function"&&!K)U.setSize(o*u,l*u);if(m=u,n=o,r=l,$)$.enabled=W<2;if(Y&&Y.shadow&&Y.shadow.mapSize.x!==v[W]){if(Y.shadow.mapSize.set(v[W],v[W]),Y.shadow.map)Y.shadow.map.dispose(),Y.shadow.map=null}}return{frame(u,o=!1){if(M)return;if(!(u>0)||u>D)return;let l=performance.now();if(o||l<T){V=16,H=0,k=0;return}if(V=V*0.95+u*1000*0.05,l<G)return;if(V>z&&W<3){if(H+=u,k=0,H>w){if(l-y<_)R=Math.min(R*4,P);W++,Y2(),G=l+4000,H=0}return}if(H=0,V<L&&W>0){if(k+=u,k>R)W--,Y2(),y=l,G=l+4000,k=0}else k=0},setShadowLight(u){Y=u||null,Y2()},get tier(){return W}}}function g(q){if(q.altKey||q.ctrlKey||q.metaKey)return!0;let J=q.target;return!!(J&&J.closest&&J.closest("input, select, textarea, [contenteditable], dialog[open]"))}function f(q,J){J=J||{};let K=J.rotateStep!=null?J.rotateStep:0.08,$=J.elevateStep!=null?J.elevateStep:0.06,U=J.minDistance!=null?J.minDistance:1.5,M=typeof J.maxDistance==="function"?J.maxDistance:()=>J.maxDistance!=null?J.maxDistance:100,Y=Math.PI/2-0.05;window.addEventListener("keydown",(A)=>{if(g(A)||J.enabled?.()===!1)return;let O=!0;switch(A.key){case"ArrowLeft":q.azimuthTarget+=K;break;case"ArrowRight":q.azimuthTarget-=K;break;case"ArrowUp":q.elevationTarget=c(q.elevationTarget+$,-Y,Y);break;case"ArrowDown":q.elevationTarget=c(q.elevationTarget-$,-Y,Y);break;case"+":case"=":q.distanceTarget=c(q.distanceTarget*0.9,U,M());break;case"-":case"_":q.distanceTarget=c(q.distanceTarget*1.12,U,M());break;default:O=!1}if(O)q.onInput?.(),A.preventDefault()})}let b,E=null;function d(q,J,K,$,U){if(!b)b=new F.Vector3;if(q.getWorldPosition(b),b.project(K),!U||b.z<-1||b.z>1||Math.abs(b.x)>1.1||Math.abs(b.y)>1.1){if(J._pVis!==!1)J._pVis=!1,J.style.opacity=0,J.style.display="none";return}if(J._pVis!==!0)J._pVis=!0,J.style.display="",J.style.opacity=1;let M=Math.round((b.x*0.5+0.5)*(E?E.width:window.innerWidth)*2)/2,Y=Math.round(((b.y*-0.5+0.5)*(E?E.height:window.innerHeight)+$)*2)/2;if(J._pX!==M||J._pY!==Y)J._pX=M,J._pY=Y,J.style.transform="translate(-50%, -50%) translate("+M+"px, "+Y+"px)"}let p=null;function Z2(q,J){let K=document.getElementById("loader");if(p)p();if(!K||K.classList.contains("loader-failed"))return null;let $=K.querySelector(".loader-text"),U=K.querySelector(".loader-bar"),M=$?$.textContent:"";if(K.classList.add("loader-failed"),K.removeAttribute("aria-hidden"),K.setAttribute("role","alert"),$)$.textContent=q;if(U)U.hidden=!0;let Y=null;if(J&&J.reload&&$&&$.parentNode)Y=document.createElement("button"),Y.type="button",Y.className="scene-nav-btn",Y.textContent="Reload",Y.addEventListener("click",()=>location.reload()),$.parentNode.appendChild(Y);let A=!0,O=()=>{if(!A)return;if(A=!1,p===O)p=null;if(Y)Y.remove();if($)$.textContent=M;if(U)U.hidden=!1;if(K.setAttribute("role","status"),K.classList.remove("loader-failed"),K.classList.contains("hidden"))K.setAttribute("aria-hidden","true")};if(J&&J.passing)p=O;return O}function N2(q){if(Z2("This device cannot run the 3D view. You can still read every explanation, fact and guide here."),q)console.error(q)}function c2(q){let J=null,K=null;q.addEventListener("webglcontextlost",()=>{clearTimeout(J),J=setTimeout(()=>{K=Z2("The 3D view stopped. Reload the page to start it again.",{reload:!0})},3000)}),q.addEventListener("webglcontextrestored",()=>{if(clearTimeout(J),K)K();K=null})}function f2(q){let J=null;try{J=new F.WebGLRenderer({failIfMajorPerformanceCaveat:!1,powerPreference:"high-performance",preserveDrawingBuffer:Boolean(globalThis.taQa),...q||{}})}catch(K){return N2(K),null}if(!J.getContext())return N2(Error("WebGL context unavailable")),null;return c2(J.domElement),J}function p2(q){q=q||{};let J=document.getElementById(q.containerId||"canvas-container"),K=()=>({width:q.sizeToContainer?Math.max(1,J.clientWidth):window.innerWidth,height:q.sizeToContainer?Math.max(1,J.clientHeight):window.innerHeight}),$=K(),U=new F.Scene;U.background=new F.Color(q.background!=null?q.background:329744);let M=new F.PerspectiveCamera(q.fov!=null?q.fov:45,$.width/$.height,q.near!=null?q.near:0.1,q.far!=null?q.far:2000),Y=f2({alpha:!1,antialias:!1});if(!Y)return null;if(Y.setSize($.width,$.height),Y.setPixelRatio(Math.min(window.devicePixelRatio||1,2)),q.shadowMap)Y.shadowMap.enabled=!0,Y.shadowMap.type=q.shadowMapType??F.PCFShadowMap;if(Y.outputColorSpace=F.SRGBColorSpace,Y.toneMapping=F.ACESFilmicToneMapping,Y.toneMappingExposure=1.1,q.canvasLabel){let G=document.getElementById(q.canvasDescriptionId);if(!G)throw Error("createScene requires canvasDescriptionId to reference a text equivalent");Y.domElement.setAttribute("tabindex","0"),Y.domElement.setAttribute("role","img"),Y.domElement.setAttribute("aria-label",q.canvasLabel),Y.domElement.setAttribute("aria-describedby",G.id)}else Y.domElement.setAttribute("aria-hidden","true");J.appendChild(Y.domElement);let A=l2(),O=null,v=null,D=null;if(q.composer!==!1)try{O=new B2(Y),O.addPass(new v2(U,M));let G=q.bloom||{};v=new a(new F.Vector2($.width,$.height),G.strength!=null?G.strength:0.55,G.radius!=null?G.radius:0.4,G.threshold!=null?G.threshold:1.35*Math.PI);let k=v.setSize.bind(v);v.setSize=(H,R)=>{let y=Math.max(1,Y.getPixelRatio());return k(Math.max(1,Math.round(H/y)),Math.max(1,Math.round(R/y)))},O.addPass(v),O.addPass(new A2),D=new L2,O.addPass(D)}catch(G){console.warn("Post-processing unavailable, falling back to direct render.",G),O=null}let L={width:$.width,height:$.height};E=L;let z=C({getSize:()=>L,bloomPass:v,composer:O,fxaaPass:D,renderer:Y,shadowLight:q.shadowLight||null});function x(){let{width:G,height:k}=K();if(G===L.width&&(q.sizeToContainer?k===L.height:Math.abs(k-L.height)<120))return;if(L.width=G,L.height=k,M.aspect=G/k,M.updateProjectionMatrix(),Y.setSize(G,k),O)O.setSize(G,k)}let w=!1,T=()=>{w=!0};if(window.addEventListener("resize",T),q.sizeToContainer)new ResizeObserver(T).observe(J);function W(){if(w){if(w=!1,x(),q.onResize)q.onResize()}if(O)O.render();else Y.render(U,M)}let V={accessibility:A,bloomPass:v,camera:M,composer:O,fxaaPass:D,quality:z,render:W,renderer:Y,resize:x,scene:U};if(/[?&]diag=1\b/.test(window.location.search))i2(V);return V}function i2(q){let J=q.renderer,K=J.domElement,$=[],U=performance.now(),M=()=>+((performance.now()-U)/1000).toFixed(2),Y=document.createElement("div");Y.style.cssText="position:fixed;z-index:9999;left:8px;bottom:8px;max-width:min(460px,calc(100vw - 16px));max-height:42vh;overflow:auto;padding:8px 10px;background:rgba(3,6,12,0.92);border:1px solid rgba(120,220,255,0.35);color:#cfe9ff;font:10px/1.45 'Fragment Mono',monospace;white-space:pre;pointer-events:auto",document.body.appendChild(Y);let A=0,O=0,v=q.quality.tier,D=K.width,L=K.height;function z(W,V){$.push({t:M(),kind:W,...V}),Y.textContent="RENDER DIAG · "+$.length+` events · D dumps JSON · C clears
`+$.slice(-14).reverse().map((G)=>G.t.toFixed(2)+"s  "+G.kind+"  "+Object.entries(G).filter(([k])=>k!=="t"&&k!=="kind").map(([k,H])=>k+"="+H).join(" ")).join(`
`)}let x=J.setSize.bind(J);J.setSize=function(W,V,G){return z("renderer.setSize",{w:W,h:V,pr:+J.getPixelRatio().toFixed(2)}),x(W,V,G)};let w=J.setPixelRatio.bind(J);if(J.setPixelRatio=function(W){return z("setPixelRatio",{pr:+W.toFixed(2)}),w(W)},q.composer){let W=q.composer.setSize.bind(q.composer);q.composer.setSize=function(V,G){return z("composer.setSize",{w:V,h:G}),W(V,G)}}z("start",{dpr:window.devicePixelRatio||1,canvas:K.width+"x"+K.height,bloom:q.bloomPass?q.bloomPass.enabled:"none"});let T=performance.now();(function W(){requestAnimationFrame(W);let V=performance.now(),G=V-T;if(T=V,O++,G>45&&G<1000)z("long frame",{ms:+G.toFixed(1),tier:q.quality.tier});if(G>A&&G<1000)A=G;if(q.quality.tier!==v)z("QUALITY TIER",{from:v,to:q.quality.tier,bloom:q.bloomPass?q.bloomPass.enabled:"none"}),v=q.quality.tier;if(K.width!==D||K.height!==L)z("CANVAS RESIZED",{from:D+"x"+L,to:K.width+"x"+K.height}),D=K.width,L=K.height})(),window.addEventListener("keydown",(W)=>{if(W.key==="d"||W.key==="D"){let V=JSON.stringify({userAgent:navigator.userAgent,dpr:window.devicePixelRatio,viewport:window.innerWidth+"x"+window.innerHeight,canvas:K.width+"x"+K.height,frames:O,worstFrameMs:+A.toFixed(1),tier:q.quality.tier,events:$},null,1);if(console.log(V),navigator.clipboard)navigator.clipboard.writeText(V);z("dumped",{events:$.length,toClipboard:!!navigator.clipboard})}if(W.key==="c"||W.key==="C")$.length=0,A=0,z("cleared",{})}),window.__diag={events:$,setup:q}}let d2='<path d="M2 1 L10 6 L2 11 Z"/>',n2='<path d="M2 1 L4.5 1 L4.5 11 L2 11 Z M7.5 1 L10 1 L10 11 L7.5 11 Z"/>';function o2(q,J,K){function $(){J.innerHTML=K.playing?n2:d2,q.setAttribute("aria-label",K.playing?"Pause simulation":"Play simulation")}return b2.addEventListener("change",()=>{if(b2.matches)K.playing=!1,$()}),q.addEventListener("click",()=>{K.playing=!K.playing,$()}),$(),$}function s2(q,J){let K=!1,$=document.getElementById("loader"),U=$?$.querySelector(".loader-bar"):null,M=U?U.querySelector(".loader-bar-fill"):null,Y=0;function A(v,D){if(!U||!(D>0))return;if(Y=Math.max(Y,c(v/D,0,1)),U.setAttribute("aria-valuenow",String(Math.round(Y*100))),M)M.style.transform="scaleX("+Y.toFixed(3)+")"}function O(){if(K)return;if(K=!0,A(1,1),$){if($.classList.add("hidden"),!$.classList.contains("loader-failed"))$.setAttribute("aria-hidden","true")}}if(q)q.onLoad=O,q.onProgress=(v,D,L)=>A(D,L);return window.setTimeout(O,J!=null?J:5000),O.progress=A,O}function t2(q,J){J=J||{};let K=J.turnStep!=null?J.turnStep:0.35,$=J.zoomFactor!=null?J.zoomFactor:0.8,U=J.minDistance!=null?J.minDistance:1.5,M=typeof J.maxDistance==="function"?J.maxDistance:()=>J.maxDistance!=null?J.maxDistance:100,Y=document.createElement("div");Y.className="view-pad",Y.setAttribute("role","group"),Y.setAttribute("aria-label",J.label||"View controls");let A={left:'<path d="M14.5 6.5 9 12l5.5 5.5"/>',right:'<path d="M9.5 6.5 15 12l-5.5 5.5"/>',in:'<path d="M12 6.5v11M6.5 12h11"/>',out:'<path d="M6.5 12h11"/>',recenter:'<circle cx="12" cy="12" r="4.5"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3"/>'};function O(D,L,z,x){let w=document.createElement("button");return w.type="button",w.className="view-pad-btn "+D,w.setAttribute("aria-label",z),w.innerHTML='<svg class="ui-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+A[L]+"</svg>",w.addEventListener("click",()=>{if(x!==J.onRecenter)q.onInput?.();x()}),Y.appendChild(w),w}O("view-pad-left","left","Turn left",()=>{q.azimuthTarget+=K}),O("view-pad-right","right","Turn right",()=>{q.azimuthTarget-=K}),O("view-pad-in","in","Zoom in",()=>{q.distanceTarget=c(q.distanceTarget*$,U,M())}),O("view-pad-out","out","Zoom out",()=>{q.distanceTarget=c(q.distanceTarget/$,U,M())});let v=null;if(J.onRecenter)v=O("view-pad-recenter","recenter","Recenter the view",J.onRecenter),v.hidden=!0;return(J.parent||document.body).appendChild(Y),{element:Y,setRecenter(D,L){if(!v)return;if(D)v.setAttribute("aria-label",D);v.hidden=!L,Y.classList.toggle("has-recenter",!!L)}}}return{bindCameraKeys:f,createFrameLoop:z0,buildNav:b0,clamp:c,createAurora:j,createLoader:s2,createOrbitControls:B,createQualityGovernor:C,createRenderer:f2,createScene:p2,createStarfield:(q)=>R2(F,q,Z(537)),createSun:I,createViewPad:t2,failWebGL:N2,GLSL_NOISE:Q,glowShell:X,ignoresSceneKeys:g,initMobileHints:f0,initMobileInfoPanels:w0,initSceneAccessibility:l2,get prefersReducedMotion(){return b2.matches},projectToScreen:d,revealRailButton:H0,seededRandom:Z,setText:S0,showSceneNotice:Z2,wirePlayPause:o2}}();window.SPACE=P0;window.THREE=F;export{F as THREE,P0 as SPACE};
