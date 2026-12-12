import{createFrameLoop as A0,buildNav as v0,clamp as h,initMobileHints as k0,initMobileInfoPanels as z0,initSceneAccessibility as h2,prefersReducedMotion as H0,revealRailButton as b0,setText as f0}from"./chrome.js?v=20261201-2";import*as _ from"three";function t2(Z,Q){Q.setDrawRange(0,0),new Z.FileLoader().setResponseType("arraybuffer").load("/assets/stars/field.bin",(j)=>{let X=new DataView(j),I=X.byteLength/6;if(!Number.isInteger(I))return;let O=new Float32Array(I*3),A=new Float32Array(I*2);for(let M=0;M<I;M++){let m=M*6,x=X.getUint16(m,!0)*(2*Math.PI/65536),w=(X.getUint16(m+2,!0)/65535-0.5)*Math.PI;O[M*3]=Math.cos(w)*Math.cos(x),O[M*3+1]=Math.sin(w),O[M*3+2]=-Math.cos(w)*Math.sin(x),A[M*2]=X.getInt8(m+4)/20,A[M*2+1]=X.getUint8(m+5)/64-0.5}Q.setAttribute("position",new Z.BufferAttribute(O,3)),Q.setAttribute("photometry",new Z.BufferAttribute(A,2)),Q.setDrawRange(0,I)})}function s2(Z,Q,j){let X=new Z.TextureLoader().load("/assets/stars/milky-way.webp");X.wrapS=Z.RepeatWrapping;let I=new Uint8Array(65536);for(let M=0;M<I.length;M++)I[M]=255*j()**6;let O=new Z.DataTexture(I,256,256,Z.RedFormat);O.wrapS=O.wrapT=Z.RepeatWrapping,O.generateMipmaps=!0,O.minFilter=Z.LinearMipmapLinearFilter,O.magFilter=Z.LinearFilter,O.needsUpdate=!0;let A=new Z.Mesh(new Z.SphereGeometry(1,96,48),new Z.ShaderMaterial({side:Z.BackSide,transparent:!0,depthWrite:!1,blending:Z.AdditiveBlending,uniforms:{light:{value:X},grain:{value:O},uExposure:Q},vertexShader:`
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
      }`}));return A.frustumCulled=!1,A.renderOrder=-1,A}function R2(Z,Q,j){let X={value:1},I={value:1},O=new Z.BufferGeometry,A=new Z.Points(O,new Z.ShaderMaterial({uniforms:{uExposure:X,uScale:I},transparent:!0,depthWrite:!1,blending:Z.AdditiveBlending,vertexShader:`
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
        size = 5.0 + 8.0 * (1.0 - smoothstep(1.0, 5.0, mag)) + 18.0 * rays;
        gl_PointSize = size * uScale;
        gl_Position = skyPosition(position);
      }`,fragmentShader:`
      uniform float uExposure;
      varying vec3 tint;
      varying float size, brightness, rays;
      void main() {
        vec2 p = abs(gl_PointCoord - 0.5) * size;
        float r2 = dot(p, p);
        float core = exp(-r2 / (0.77 + 0.39 * brightness));
        float halo = 0.023 * exp(-r2 / 11.0);
        float spikes = 0.095 * rays * exp(-3.8 * min(p.x, p.y) - 0.29 * sqrt(r2));
        gl_FragColor = vec4(tint * brightness * uExposure * (core + halo + spikes), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}));A.name="Stars",A.frustumCulled=!1,A.renderOrder=-2,A.rotation.x=-Z.MathUtils.degToRad(23.4392911),A.add(s2(Z,X,j)),t2(Z,O);let M=new Z.Vector3,m=new Z.Vector3;return A.onBeforeRender=(x,w,g)=>{I.value=x.getPixelRatio(),M.set(0,0,0).unproject(g).sub(g.position).normalize(),m.subVectors(Q.position,Q.isDirectionalLight?Q.target.position:g.position).normalize();let F2=Q.visible?Z.MathUtils.smoothstep(M.dot(m),0.42,0.99):0;X.value=1-0.7*F2},{points:A}}import{HalfFloatType as J0,NoBlending as K0,Timer as Y0,Vector2 as x2,WebGLRenderTarget as Q0}from"three";var a={name:"CopyShader",uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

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


		}`};import{ShaderMaterial as P2,UniformsUtils as q0}from"three";import{BufferGeometry as a2,Float32BufferAttribute as S2,OrthographicCamera as r2,Mesh as e2}from"three";class c{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error("THREE.Pass: .render() must be implemented in derived pass.")}dispose(){}}var Z0=new r2(-1,1,1,-1,0,1);class y2 extends a2{constructor(){super();this.setAttribute("position",new S2([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute("uv",new S2([0,2,0,0,2,0],2))}}var $0=new y2;class n{constructor(Z){this._mesh=new e2($0,Z)}dispose(){this._mesh.geometry.dispose()}render(Z){Z.render(this._mesh,Z0)}get material(){return this._mesh.material}set material(Z){this._mesh.material=Z}}class Z2 extends c{constructor(Z,Q="tDiffuse"){super();if(this.textureID=Q,this.uniforms=null,this.material=null,Z instanceof P2)this.uniforms=Z.uniforms,this.material=Z;else if(Z)this.uniforms=q0.clone(Z.uniforms),this.material=new P2({name:Z.name!==void 0?Z.name:"unspecified",defines:Object.assign({},Z.defines),uniforms:this.uniforms,vertexShader:Z.vertexShader,fragmentShader:Z.fragmentShader});this._fsQuad=new n(this.material)}render(Z,Q,j){if(this.uniforms[this.textureID])this.uniforms[this.textureID].value=j.texture;if(this._fsQuad.material=this.material,this.renderToScreen)Z.setRenderTarget(null),this._fsQuad.render(Z);else{if(Z.setRenderTarget(Q),this.clear)Z.clear(Z.autoClearColor,Z.autoClearDepth,Z.autoClearStencil);this._fsQuad.render(Z)}}dispose(){this.material.dispose(),this._fsQuad.dispose()}}class _2 extends c{constructor(Z,Q){super();this.scene=Z,this.camera=Q,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(Z,Q,j){let X=Z.getContext(),I=Z.state;I.buffers.color.setMask(!1),I.buffers.depth.setMask(!1),I.buffers.color.setLocked(!0),I.buffers.depth.setLocked(!0);let O,A;if(this.inverse)O=0,A=1;else O=1,A=0;if(I.buffers.stencil.setTest(!0),I.buffers.stencil.setOp(X.REPLACE,X.REPLACE,X.REPLACE),I.buffers.stencil.setFunc(X.ALWAYS,O,4294967295),I.buffers.stencil.setClear(A),I.buffers.stencil.setLocked(!0),Z.setRenderTarget(j),this.clear)Z.clear();if(Z.render(this.scene,this.camera),Z.setRenderTarget(Q),this.clear)Z.clear();Z.render(this.scene,this.camera),I.buffers.color.setLocked(!1),I.buffers.depth.setLocked(!1),I.buffers.color.setMask(!0),I.buffers.depth.setMask(!0),I.buffers.stencil.setLocked(!1),I.buffers.stencil.setFunc(X.EQUAL,1,4294967295),I.buffers.stencil.setOp(X.KEEP,X.KEEP,X.KEEP),I.buffers.stencil.setLocked(!0)}}class D2 extends c{constructor(){super();this.needsSwap=!1}render(Z){Z.state.buffers.stencil.setLocked(!1),Z.state.buffers.stencil.setTest(!1)}}class B2{constructor(Z,Q){if(this.renderer=Z,this._pixelRatio=Z.getPixelRatio(),Q===void 0){let j=Z.getSize(new x2);this._width=j.width,this._height=j.height,Q=new Q0(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:J0}),Q.texture.name="EffectComposer.rt1"}else this._width=Q.width,this._height=Q.height;this.renderTarget1=Q,this.renderTarget2=Q.clone(),this.renderTarget2.texture.name="EffectComposer.rt2",this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new Z2(a),this.copyPass.material.blending=K0,this.timer=new Y0}swapBuffers(){let Z=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=Z}addPass(Z){this.passes.push(Z),Z.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(Z,Q){this.passes.splice(Q,0,Z),Z.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(Z){let Q=this.passes.indexOf(Z);if(Q!==-1)this.passes.splice(Q,1)}isLastEnabledPass(Z){for(let Q=Z+1;Q<this.passes.length;Q++)if(this.passes[Q].enabled)return!1;return!0}render(Z){if(this.timer.update(),Z===void 0)Z=this.timer.getDelta();let Q=this.renderer.getRenderTarget(),j=!1;for(let X=0,I=this.passes.length;X<I;X++){let O=this.passes[X];if(O.enabled===!1)continue;if(O.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(X),O.render(this.renderer,this.writeBuffer,this.readBuffer,Z,j),O.needsSwap){if(j){let A=this.renderer.getContext(),M=this.renderer.state.buffers.stencil;M.setFunc(A.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,Z),M.setFunc(A.EQUAL,1,4294967295)}this.swapBuffers()}if(_2!==void 0){if(O instanceof _2)j=!0;else if(O instanceof D2)j=!1}}this.renderer.setRenderTarget(Q)}reset(Z){if(Z===void 0){let Q=this.renderer.getSize(new x2);this._pixelRatio=this.renderer.getPixelRatio(),this._width=Q.width,this._height=Q.height,Z=this.renderTarget1.clone(),Z.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=Z,this.renderTarget2=Z.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(Z,Q){this._width=Z,this._height=Q;let j=this._width*this._pixelRatio,X=this._height*this._pixelRatio;this.renderTarget1.setSize(j,X),this.renderTarget2.setSize(j,X);for(let I=0;I<this.passes.length;I++)this.passes[I].setSize(j,X)}setPixelRatio(Z){this._pixelRatio=Z,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}}import{Vector2 as I0}from"three";var E2={name:"FXAAShader",uniforms:{tDiffuse:{value:null},resolution:{value:new I0(0.0009765625,0.001953125)}},vertexShader:`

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

		}`};class L2 extends Z2{constructor(){super(E2)}setSize(Z,Q){this.material.uniforms.resolution.value.set(1/Z,1/Q)}}import{ColorManagement as _0,RawShaderMaterial as G0,UniformsUtils as F0,LinearToneMapping as X0,ReinhardToneMapping as j0,CineonToneMapping as N0,AgXToneMapping as O0,ACESFilmicToneMapping as C0,NeutralToneMapping as U0,CustomToneMapping as V0,SRGBTransfer as W0}from"three";var $2={name:"OutputShader",uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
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

		}`};class A2 extends c{constructor(){super();this.isOutputPass=!0,this.uniforms=F0.clone($2.uniforms),this.material=new G0({name:$2.name,uniforms:this.uniforms,vertexShader:$2.vertexShader,fragmentShader:$2.fragmentShader}),this._fsQuad=new n(this.material),this._outputColorSpace=null,this._toneMapping=null}render(Z,Q,j){if(this.uniforms.tDiffuse.value=j.texture,this.uniforms.toneMappingExposure.value=Z.toneMappingExposure,this._outputColorSpace!==Z.outputColorSpace||this._toneMapping!==Z.toneMapping){if(this._outputColorSpace=Z.outputColorSpace,this._toneMapping=Z.toneMapping,this.material.defines={},_0.getTransfer(this._outputColorSpace)===W0)this.material.defines.SRGB_TRANSFER="";if(this._toneMapping===X0)this.material.defines.LINEAR_TONE_MAPPING="";else if(this._toneMapping===j0)this.material.defines.REINHARD_TONE_MAPPING="";else if(this._toneMapping===N0)this.material.defines.CINEON_TONE_MAPPING="";else if(this._toneMapping===C0)this.material.defines.ACES_FILMIC_TONE_MAPPING="";else if(this._toneMapping===O0)this.material.defines.AGX_TONE_MAPPING="";else if(this._toneMapping===U0)this.material.defines.NEUTRAL_TONE_MAPPING="";else if(this._toneMapping===V0)this.material.defines.CUSTOM_TONE_MAPPING="";this.material.needsUpdate=!0}if(this.renderToScreen===!0)Z.setRenderTarget(null),this._fsQuad.render(Z);else{if(Z.setRenderTarget(Q),this.clear)Z.clear(Z.autoClearColor,Z.autoClearDepth,Z.autoClearStencil);this._fsQuad.render(Z)}}dispose(){this.material.dispose(),this._fsQuad.dispose()}}import{Color as M0}from"three";class v2 extends c{constructor(Z,Q,j=null,X=null,I=null){super();this.scene=Z,this.camera=Q,this.overrideMaterial=j,this.clearColor=X,this.clearAlpha=I,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this.isRenderPass=!0,this._oldClearColor=new M0}render(Z,Q,j){let X=Z.autoClear;Z.autoClear=!1;let I,O;if(this.overrideMaterial!==null)O=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial;if(this.clearColor!==null)Z.getClearColor(this._oldClearColor),Z.setClearColor(this.clearColor,Z.getClearAlpha());if(this.clearAlpha!==null)I=Z.getClearAlpha(),Z.setClearAlpha(this.clearAlpha);if(this.clearDepth==!0)Z.clearDepth();if(Z.setRenderTarget(this.renderToScreen?null:j),this.clear===!0)Z.clear(Z.autoClearColor,Z.autoClearDepth,Z.autoClearStencil);if(Z.render(this.scene,this.camera),this.clearColor!==null)Z.setClearColor(this._oldClearColor);if(this.clearAlpha!==null)Z.setClearAlpha(I);if(this.overrideMaterial!==null)this.scene.overrideMaterial=O;Z.autoClear=X}}import{AdditiveBlending as B0,Color as g2,HalfFloatType as k2,MeshBasicMaterial as L0,ShaderMaterial as G2,UniformsUtils as u2,Vector2 as d,Vector3 as q2,WebGLRenderTarget as z2}from"three";import{Color as D0}from"three";var T2={name:"LuminosityHighPassShader",uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new D0(0)},defaultOpacity:{value:0}},vertexShader:`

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

		}`};class o extends c{constructor(Z,Q=1,j,X){super();this.strength=Q,this.radius=j,this.threshold=X,this.resolution=Z!==void 0?new d(Z.x,Z.y):new d(256,256),this.clearColor=new g2(0,0,0),this.needsSwap=!1,this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let I=Math.round(this.resolution.x/2),O=Math.round(this.resolution.y/2);this.renderTargetBright=new z2(I,O,{type:k2}),this.renderTargetBright.texture.name="UnrealBloomPass.bright",this.renderTargetBright.texture.generateMipmaps=!1;for(let x=0;x<this.nMips;x++){let w=new z2(I,O,{type:k2});w.texture.name="UnrealBloomPass.h"+x,w.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(w);let g=new z2(I,O,{type:k2});g.texture.name="UnrealBloomPass.v"+x,g.texture.generateMipmaps=!1,this.renderTargetsVertical.push(g),I=Math.round(I/2),O=Math.round(O/2)}let A=T2;this.highPassUniforms=u2.clone(A.uniforms),this.highPassUniforms.luminosityThreshold.value=X,this.highPassUniforms.smoothWidth.value=0.01,this.materialHighPassFilter=new G2({uniforms:this.highPassUniforms,vertexShader:A.vertexShader,fragmentShader:A.fragmentShader}),this.separableBlurMaterials=[];let M=[6,10,14,18,22];I=Math.round(this.resolution.x/2),O=Math.round(this.resolution.y/2);for(let x=0;x<this.nMips;x++)this.separableBlurMaterials.push(this._getSeparableBlurMaterial(M[x])),this.separableBlurMaterials[x].uniforms.invSize.value=new d(1/I,1/O),I=Math.round(I/2),O=Math.round(O/2);this.compositeMaterial=this._getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=Q,this.compositeMaterial.uniforms.bloomRadius.value=0.1;let m=[1,0.8,0.6,0.4,0.2];this.compositeMaterial.uniforms.bloomFactors.value=m,this.bloomTintColors=[new q2(1,1,1),new q2(1,1,1),new q2(1,1,1),new q2(1,1,1),new q2(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,this.copyUniforms=u2.clone(a.uniforms),this.blendMaterial=new G2({uniforms:this.copyUniforms,vertexShader:a.vertexShader,fragmentShader:a.fragmentShader,premultipliedAlpha:!0,blending:B0,depthTest:!1,depthWrite:!1,transparent:!0}),this._oldClearColor=new g2,this._oldClearAlpha=1,this._basic=new L0,this._fsQuad=new n(null)}dispose(){for(let Z=0;Z<this.renderTargetsHorizontal.length;Z++)this.renderTargetsHorizontal[Z].dispose();for(let Z=0;Z<this.renderTargetsVertical.length;Z++)this.renderTargetsVertical[Z].dispose();this.renderTargetBright.dispose();for(let Z=0;Z<this.separableBlurMaterials.length;Z++)this.separableBlurMaterials[Z].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this._basic.dispose(),this._fsQuad.dispose()}setSize(Z,Q){let j=Math.round(Z/2),X=Math.round(Q/2);this.renderTargetBright.setSize(j,X);for(let I=0;I<this.nMips;I++)this.renderTargetsHorizontal[I].setSize(j,X),this.renderTargetsVertical[I].setSize(j,X),this.separableBlurMaterials[I].uniforms.invSize.value=new d(1/j,1/X),j=Math.round(j/2),X=Math.round(X/2)}render(Z,Q,j,X,I){Z.getClearColor(this._oldClearColor),this._oldClearAlpha=Z.getClearAlpha();let O=Z.autoClear;if(Z.autoClear=!1,Z.setClearColor(this.clearColor,0),I)Z.state.buffers.stencil.setTest(!1);if(this.renderToScreen)this._fsQuad.material=this._basic,this._basic.map=j.texture,Z.setRenderTarget(null),Z.clear(),this._fsQuad.render(Z);this.highPassUniforms.tDiffuse.value=j.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this._fsQuad.material=this.materialHighPassFilter,Z.setRenderTarget(this.renderTargetBright),Z.clear(),this._fsQuad.render(Z);let A=this.renderTargetBright;for(let M=0;M<this.nMips;M++)this._fsQuad.material=this.separableBlurMaterials[M],this.separableBlurMaterials[M].uniforms.colorTexture.value=A.texture,this.separableBlurMaterials[M].uniforms.direction.value=o.BlurDirectionX,Z.setRenderTarget(this.renderTargetsHorizontal[M]),Z.clear(),this._fsQuad.render(Z),this.separableBlurMaterials[M].uniforms.colorTexture.value=this.renderTargetsHorizontal[M].texture,this.separableBlurMaterials[M].uniforms.direction.value=o.BlurDirectionY,Z.setRenderTarget(this.renderTargetsVertical[M]),Z.clear(),this._fsQuad.render(Z),A=this.renderTargetsVertical[M];if(this._fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,Z.setRenderTarget(this.renderTargetsHorizontal[0]),Z.clear(),this._fsQuad.render(Z),this._fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,I)Z.state.buffers.stencil.setTest(!0);if(this.renderToScreen)Z.setRenderTarget(null),this._fsQuad.render(Z);else Z.setRenderTarget(j),this._fsQuad.render(Z);Z.setClearColor(this._oldClearColor,this._oldClearAlpha),Z.autoClear=O}_getSeparableBlurMaterial(Z){let Q=[],j=Z/3;for(let X=0;X<Z;X++)Q.push(0.39894*Math.exp(-0.5*X*X/(j*j))/j);return new G2({defines:{KERNEL_RADIUS:Z},uniforms:{colorTexture:{value:null},invSize:{value:new d(0.5,0.5)},direction:{value:new d(0.5,0.5)},gaussianCoefficients:{value:Q}},vertexShader:`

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

				}`})}}o.BlurDirectionX=new d(1,0);o.BlurDirectionY=new d(0,1);var w0=function(){function Z($){let J=$>>>0;return()=>{return J=J*1664525+1013904223>>>0,J/4294967296}}let Q=`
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
`;function j($,J,K){let q=(T)=>T-Math.floor(T/289)*289,C=(T)=>q((T*34+1)*T),D=($+J+K)/3,Y=Math.floor($+D),L=Math.floor(J+D),N=Math.floor(K+D),z=(Y+L+N)/6,W=$-Y+z,B=J-L+z,v=K-N+z,R=W>=B?1:0,H=B>=v?1:0,S=v>=W?1:0,V=Math.min(R,1-S),U=Math.min(H,1-R),F=Math.min(S,1-H),k=Math.max(R,1-S),b=Math.max(H,1-R),y=Math.max(S,1-H),G=[[W,B,v],[W-V+0.16666666666666666,B-U+0.16666666666666666,v-F+0.16666666666666666],[W-k+0.3333333333333333,B-b+0.3333333333333333,v-y+0.3333333333333333],[W-0.5,B-0.5,v-0.5]],f=q(Y),P=q(L),l=q(N),p=[0,V,k,1],t=[0,U,b,1],s=[0,F,y,1],J2=0.142857142857,E=0.285714285714,i=-0.9285714285715,u=0.142857142857,e=0;for(let T=0;T<4;T++){let b2=C(C(C(l+s[T])+P+t[T])+f+p[T]),N2=b2-49*Math.floor(b2*0.142857142857*0.142857142857),O2=Math.floor(N2*0.142857142857)*0.285714285714+-0.9285714285715,C2=Math.floor(N2-7*Math.floor(N2*0.142857142857))*0.285714285714+-0.9285714285715,f2=1-Math.abs(O2)-Math.abs(C2),w2=f2<=0?-1:0,K2=O2+(Math.floor(O2)*2+1)*w2,Y2=C2+(Math.floor(C2)*2+1)*w2,Q2=f2,U2=1.79284291400159-0.85373472095314*(K2*K2+Y2*Y2+Q2*Q2);K2*=U2,Y2*=U2,Q2*=U2;let[V2,W2,M2]=G[T],I2=Math.max(0.6-(V2*V2+W2*W2+M2*M2),0);I2*=I2,e+=I2*I2*(K2*V2+Y2*W2+Q2*M2)}return 42*e}function X($,J,K,q,C){return new _.Mesh(new _.SphereGeometry($,64,64),new _.ShaderMaterial({transparent:!0,side:_.BackSide,blending:_.AdditiveBlending,depthWrite:!1,uniforms:{c:{value:new _.Color(J)},b:{value:K},e:{value:q},m:{value:C}},vertexShader:`
          varying vec3 vN;
          void main() { vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,fragmentShader:`
          varying vec3 vN; uniform vec3 c; uniform float b; uniform float e; uniform float m;
          void main() {
            float intensity = pow(max(b - dot(vN, vec3(0.0, 0.0, 1.0)), 0.0), e);
            gl_FragColor = vec4(c, 1.0) * intensity * m;
          }`}))}function I($){let J=new _.Group,K={uOutputScale:{value:1},uTime:{value:0}},q=new _.Mesh(new _.SphereGeometry($,64,64),new _.ShaderMaterial({uniforms:K,vertexShader:`
          varying vec3 vPos; varying vec3 vN;
          void main() {
            vPos = position; vN = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,fragmentShader:Q+`
          varying vec3 vPos; varying vec3 vN; uniform float uOutputScale; uniform float uTime;
          void main() {
            vec3 p = normalize(vPos);
            float n1 = fbm(p * 3.5 + vec3(uTime * 0.04, uTime * 0.03, -uTime * 0.02));
            float n2 = fbm(p * 9.0 - vec3(uTime * 0.06, 0.0, uTime * 0.05));
            float v = clamp(0.5 + n1 * 0.55 + n2 * 0.35, 0.0, 1.0);
            vec3 deep = vec3(0.82, 0.28, 0.02);
            vec3 mid  = vec3(1.00, 0.62, 0.12);
            vec3 hot  = vec3(1.00, 0.95, 0.74);
            vec3 col = mix(deep, mid, smoothstep(0.18, 0.55, v));
            col = mix(col, hot, smoothstep(0.55, 0.92, v));
            float limb = clamp(dot(normalize(vN), vec3(0.0, 0.0, 1.0)), 0.0, 1.0);
            col *= 0.5 + 0.7 * limb;
            // Keep this custom emissive shader in the same HDR range as the
            // r155-migrated direct lights so its hottest regions still bloom.
            gl_FragColor = vec4(col * 1.45 * uOutputScale, 1.0);
          }`})),C=X($*1.08,16759376,0.7,2,1),D=X($*1.45,16747056,0.55,3,0.6);return J.add(q,C,D),{group:J,core:q,inner:C,corona:D,uniforms:K}}function O($){let J={uIntensity:{value:1},uSunDir:{value:new _.Vector3(-1,0,0)}},K=80.65*Math.PI/180,q=72.68*Math.PI/180;J.uMagNorth={value:new _.Vector3(Math.cos(K)*Math.cos(q),Math.sin(K),Math.cos(K)*Math.sin(q)).normalize()};let C=0.4,D=0.072,Y=0.028,L=1.2,N=0.21,z=0.59,W=512,B=96,v=J.uMagNorth.value,R=new _.Vector3().crossVectors(v,new _.Vector3(0,0,1)).normalize(),H=new _.Vector3().crossVectors(v,R).normalize(),S=(b,y,G)=>{let f=0,P=0.5;for(let l=0;l<3;l++)f+=P*j(b,y,G),b*=2.02,y*=2.02,G*=2.02,P*=0.5;return f},V=new Uint8Array(W*B),U=new _.Vector3;for(let b=0;b<B;b++){let y=N+(b+0.5)/B*(z-N);for(let G=0;G<W;G++){let f=(G+0.5)/W*Math.PI*2-Math.PI;U.copy(v).multiplyScalar(Math.cos(y)).addScaledVector(R,Math.sin(y)*Math.cos(f)).addScaledVector(H,Math.sin(y)*Math.sin(f));let P=Y*j(U.x*3.2,U.y*3.2,U.z*3.2),l=Math.exp(-(((y-C-P)/D)**2)),p=0.5+0.5*Math.sin(f*16+S(U.x*4.6,U.y*4.6,U.z*4.6)*3);p=Math.max(p,0)**1.8;let t=0.62+0.38*S(U.x*6.2,U.y*6.2,U.z*6.2),s=l*(0.32+0.68*p)*t;V[b*W+G]=Math.round(Math.sqrt(Math.min(Math.max(s/L,0),1))*255)}}let F=new _.DataTexture(V,W,B,_.RedFormat);F.wrapS=_.RepeatWrapping,F.wrapT=_.ClampToEdgeWrapping,F.magFilter=_.LinearFilter,F.minFilter=_.LinearFilter,F.needsUpdate=!0,J.uPattern={value:F};let k=new _.Mesh(new _.SphereGeometry($,64,48),new _.ShaderMaterial({uniforms:J,transparent:!0,depthWrite:!1,blending:_.AdditiveBlending,side:_.FrontSide,vertexShader:`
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
          }`}));return k.renderOrder=1,{mesh:k,uniforms:J}}function A($,J,K){K=K||{};let q={target:K.target?K.target.clone():new _.Vector3(0,0,0),azimuth:K.azimuth!=null?K.azimuth:0.3,elevation:K.elevation!=null?K.elevation:0.2,distance:K.distance!=null?K.distance:11,interacting:!1};q.azimuthTarget=q.azimuth,q.elevationTarget=q.elevation,q.distanceTarget=q.distance;let C=K.minDistance!=null?K.minDistance:3,D=typeof K.maxDistance==="function"?K.maxDistance:()=>K.maxDistance!=null?K.maxDistance:55,Y=K.zoomSpeed!=null?K.zoomSpeed:0.012,L=K.zoomDistanceScale!=null?K.zoomDistanceScale:0,N=K.damping!=null?K.damping:0.12,z=K.distanceDamping!=null?K.distanceDamping:N,W=K.onPick,B=K.pickThreshold!=null?K.pickThreshold:6,v=Math.PI/2-0.05;function R(){$.position.set(q.target.x+q.distance*Math.cos(q.elevation)*Math.sin(q.azimuth),q.target.y+q.distance*Math.sin(q.elevation),q.target.z+q.distance*Math.cos(q.elevation)*Math.cos(q.azimuth)),$.lookAt(q.target)}R();let H=!1,S=0,V=0,U=0;J.addEventListener("mousedown",(G)=>{H=!0,q.interacting=!0,S=0,V=G.clientX,U=G.clientY}),window.addEventListener("mousemove",(G)=>{if(!H)return;let f=G.clientX-V,P=G.clientY-U;S+=Math.abs(f)+Math.abs(P),q.azimuthTarget-=f*0.005,q.elevationTarget+=P*0.005,q.elevationTarget=h(q.elevationTarget,-v,v),V=G.clientX,U=G.clientY}),window.addEventListener("mouseup",(G)=>{if(H&&W&&S<B)W(G.clientX,G.clientY);H=!1,q.interacting=!1}),window.addEventListener("mouseleave",()=>{H=!1,q.interacting=!1}),J.addEventListener("wheel",(G)=>{q.distanceTarget+=G.deltaY*Y*(1+q.distance*L),q.distanceTarget=h(q.distanceTarget,C,D()),G.preventDefault()},{passive:!1});let F=null,k=null,b=null,y=0;return J.addEventListener("touchstart",(G)=>{if(q.interacting=G.touches.length>0,G.touches.length===1)F={x:G.touches[0].clientX,y:G.touches[0].clientY},b={x:G.touches[0].clientX,y:G.touches[0].clientY},y=0;else if(G.touches.length===2){let f=G.touches[0].clientX-G.touches[1].clientX,P=G.touches[0].clientY-G.touches[1].clientY;k=Math.hypot(f,P),b=null}},{passive:!0}),J.addEventListener("touchmove",(G)=>{if(G.touches.length===1&&F){let f=G.touches[0].clientX-F.x,P=G.touches[0].clientY-F.y;y+=Math.abs(f)+Math.abs(P),q.azimuthTarget-=f*0.005,q.elevationTarget+=P*0.005,q.elevationTarget=h(q.elevationTarget,-v,v),F={x:G.touches[0].clientX,y:G.touches[0].clientY},G.preventDefault()}else if(G.touches.length===2&&k){let f=G.touches[0].clientX-G.touches[1].clientX,P=G.touches[0].clientY-G.touches[1].clientY,l=Math.hypot(f,P);q.distanceTarget*=k/l,q.distanceTarget=h(q.distanceTarget,C,D()),k=l,G.preventDefault()}},{passive:!1}),J.addEventListener("touchend",(G)=>{if(G.touches.length===0&&W&&b&&y<10)W(b.x,b.y);F=G.touches.length===1?{x:G.touches[0].clientX,y:G.touches[0].clientY}:null,k=null,b=null,q.interacting=G.touches.length>0}),J.addEventListener("touchcancel",()=>{F=null,k=null,b=null,y=0,q.interacting=!1}),q.maxDistance=D,q.update=function(){q.azimuth+=(q.azimuthTarget-q.azimuth)*N,q.elevation+=(q.elevationTarget-q.elevation)*N,q.distanceTarget=h(q.distanceTarget,C,D()),q.distance+=(q.distanceTarget-q.distance)*z,R()},q}function M($){let J=$.renderer,K=$.composer||null,q=$.bloomPass||null,C=$.fxaaPass||null,D=Boolean(globalThis.taQa),Y=$.shadowLight||null,L=Math.min(window.devicePixelRatio||1,2),N=[L,Math.min(L,1.5),Math.min(L,1.25),Math.min(L,1)],z=[2048,2048,1024,512],W=1,B=18,v=24,R=1500,H=0.75,S=performance.now()+R,V=0,U=16,F=0,k=0,b=0,y=6,G=-1/0,f=12000,P=600,l=$.getSize?$.getSize():{width:window.innerWidth,height:window.innerHeight},p=L,t=l.width,s=l.height;function J2(){let E=N[V],{width:i,height:u}=$.getSize?$.getSize():{width:window.innerWidth,height:window.innerHeight},e=E!==p,T=i!==t||u!==s;if(e){if(J.setPixelRatio(E),K)K.setPixelRatio(E)}if(T){if(J.setSize(i,u),K)K.setSize(i,u)}if((e||T)&&C&&typeof C.setSize==="function"&&!K)C.setSize(i*E,u*E);if(p=E,t=i,s=u,q)q.enabled=V<2;if(Y&&Y.shadow&&Y.shadow.mapSize.x!==z[V]){if(Y.shadow.mapSize.set(z[V],z[V]),Y.shadow.map)Y.shadow.map.dispose(),Y.shadow.map=null}}return{frame(E,i=!1){if(D)return;if(!(E>0)||E>W)return;let u=performance.now();if(i||u<S){U=16,b=0,k=0;return}if(U=U*0.95+E*1000*0.05,u<F)return;if(U>v&&V<3){if(b+=E,k=0,b>H){if(u-G<f)y=Math.min(y*4,P);V++,J2(),F=u+4000,b=0}return}if(b=0,U<B&&V>0){if(k+=E,k>y)V--,J2(),G=u,F=u+4000,k=0}else k=0},setShadowLight(E){Y=E||null,J2()},get tier(){return V}}}function m($){if($.altKey||$.ctrlKey||$.metaKey)return!0;let J=$.target;return!!(J&&J.closest&&J.closest("input, select, textarea, [contenteditable], dialog[open]"))}function x($,J){J=J||{};let K=J.rotateStep!=null?J.rotateStep:0.08,q=J.elevateStep!=null?J.elevateStep:0.06,C=J.minDistance!=null?J.minDistance:1.5,D=typeof J.maxDistance==="function"?J.maxDistance:()=>J.maxDistance!=null?J.maxDistance:100,Y=Math.PI/2-0.05;window.addEventListener("keydown",(L)=>{if(m(L))return;let N=!0;switch(L.key){case"ArrowLeft":$.azimuthTarget+=K;break;case"ArrowRight":$.azimuthTarget-=K;break;case"ArrowUp":$.elevationTarget=h($.elevationTarget+q,-Y,Y);break;case"ArrowDown":$.elevationTarget=h($.elevationTarget-q,-Y,Y);break;case"+":case"=":$.distanceTarget=h($.distanceTarget*0.9,C,D());break;case"-":case"_":$.distanceTarget=h($.distanceTarget*1.12,C,D());break;default:N=!1}if(N)L.preventDefault()})}let w,g=null;function F2($,J,K,q,C){if(!w)w=new _.Vector3;if($.getWorldPosition(w),w.project(K),!C||w.z<-1||w.z>1||Math.abs(w.x)>1.1||Math.abs(w.y)>1.1){J.style.opacity=0,J.style.display="none";return}J.style.display="",J.style.transform="translate(-50%, -50%) translate("+(w.x*0.5+0.5)*(g?g.width:window.innerWidth)+"px, "+((w.y*-0.5+0.5)*(g?g.height:window.innerHeight)+q)+"px)",J.style.opacity=1}let r=null;function X2($,J){let K=document.getElementById("loader");if(r)r();if(!K||K.classList.contains("loader-failed"))return null;let q=K.querySelector(".loader-text"),C=K.querySelector(".loader-bar"),D=q?q.textContent:"";if(K.classList.add("loader-failed"),K.removeAttribute("aria-hidden"),K.setAttribute("role","alert"),q)q.textContent=$;if(C)C.hidden=!0;let Y=null;if(J&&J.reload&&q&&q.parentNode)Y=document.createElement("button"),Y.type="button",Y.className="scene-nav-btn",Y.textContent="Reload",Y.addEventListener("click",()=>location.reload()),q.parentNode.appendChild(Y);let L=!0,N=()=>{if(!L)return;if(L=!1,r===N)r=null;if(Y)Y.remove();if(q)q.textContent=D;if(C)C.hidden=!1;if(K.setAttribute("role","status"),K.classList.remove("loader-failed"),K.classList.contains("hidden"))K.setAttribute("aria-hidden","true")};if(J&&J.passing)r=N;return N}function j2($){if(X2("This device cannot run the 3D view. You can still read every explanation, fact and guide here."),$)console.error($)}function m2($){let J=null,K=null;$.addEventListener("webglcontextlost",()=>{clearTimeout(J),J=setTimeout(()=>{K=X2("The 3D view stopped. Reload the page to start it again.",{reload:!0})},3000)}),$.addEventListener("webglcontextrestored",()=>{if(clearTimeout(J),K)K();K=null})}function H2($){let J=null;try{J=new _.WebGLRenderer({failIfMajorPerformanceCaveat:!1,powerPreference:"high-performance",preserveDrawingBuffer:Boolean(globalThis.taQa),...$||{}})}catch(K){return j2(K),null}if(!J.getContext())return j2(Error("WebGL context unavailable")),null;return m2(J.domElement),J}function l2($){$=$||{};let J=document.getElementById($.containerId||"canvas-container"),K=()=>({width:$.sizeToContainer?Math.max(1,J.clientWidth):window.innerWidth,height:$.sizeToContainer?Math.max(1,J.clientHeight):window.innerHeight}),q=K(),C=new _.Scene;C.background=new _.Color($.background!=null?$.background:329744);let D=new _.PerspectiveCamera($.fov!=null?$.fov:45,q.width/q.height,$.near!=null?$.near:0.1,$.far!=null?$.far:2000),Y=H2({alpha:!1,antialias:!1});if(!Y)return null;if(Y.setSize(q.width,q.height),Y.setPixelRatio(Math.min(window.devicePixelRatio||1,2)),$.shadowMap)Y.shadowMap.enabled=!0,Y.shadowMap.type=$.shadowMapType??_.PCFShadowMap;if(Y.outputColorSpace=_.SRGBColorSpace,Y.toneMapping=_.ACESFilmicToneMapping,Y.toneMappingExposure=1.1,$.canvasLabel){let F=document.getElementById($.canvasDescriptionId);if(!F)throw Error("createScene requires canvasDescriptionId to reference a text equivalent");Y.domElement.setAttribute("tabindex","0"),Y.domElement.setAttribute("role","img"),Y.domElement.setAttribute("aria-label",$.canvasLabel),Y.domElement.setAttribute("aria-describedby",F.id)}else Y.domElement.setAttribute("aria-hidden","true");J.appendChild(Y.domElement);let L=h2(),N=null,z=null,W=null;if($.composer!==!1)try{N=new B2(Y),N.addPass(new v2(C,D));let F=$.bloom||{};z=new o(new _.Vector2(window.innerWidth,window.innerHeight),F.strength!=null?F.strength:0.55,F.radius!=null?F.radius:0.4,F.threshold!=null?F.threshold:1.35*Math.PI),N.addPass(z),N.addPass(new A2),W=new L2,N.addPass(W)}catch(F){console.warn("Post-processing unavailable, falling back to direct render.",F),N=null}let B={width:q.width,height:q.height};g=B;let v=M({getSize:()=>B,bloomPass:z,composer:N,fxaaPass:W,renderer:Y,shadowLight:$.shadowLight||null});function R(){let{width:F,height:k}=K();if(F===B.width&&($.sizeToContainer?k===B.height:Math.abs(k-B.height)<120))return;if(B.width=F,B.height=k,D.aspect=F/k,D.updateProjectionMatrix(),Y.setSize(F,k),N)N.setSize(F,k)}let H=!1,S=()=>{H=!0};if(window.addEventListener("resize",S),$.sizeToContainer)new ResizeObserver(S).observe(J);function V(){if(H){if(H=!1,R(),$.onResize)$.onResize()}if(N)N.render();else Y.render(C,D)}let U={accessibility:L,bloomPass:z,camera:D,composer:N,fxaaPass:W,quality:v,render:V,renderer:Y,resize:R,scene:C};if(/[?&]diag=1\b/.test(window.location.search))c2(U);return U}function c2($){let J=$.renderer,K=J.domElement,q=[],C=performance.now(),D=()=>+((performance.now()-C)/1000).toFixed(2),Y=document.createElement("div");Y.style.cssText="position:fixed;z-index:9999;left:8px;bottom:8px;max-width:min(460px,calc(100vw - 16px));max-height:42vh;overflow:auto;padding:8px 10px;background:rgba(3,6,12,0.92);border:1px solid rgba(120,220,255,0.35);color:#cfe9ff;font:10px/1.45 'Fragment Mono',monospace;white-space:pre;pointer-events:auto",document.body.appendChild(Y);let L=0,N=0,z=$.quality.tier,W=K.width,B=K.height;function v(V,U){q.push({t:D(),kind:V,...U}),Y.textContent="RENDER DIAG · "+q.length+` events · D dumps JSON · C clears
`+q.slice(-14).reverse().map((F)=>F.t.toFixed(2)+"s  "+F.kind+"  "+Object.entries(F).filter(([k])=>k!=="t"&&k!=="kind").map(([k,b])=>k+"="+b).join(" ")).join(`
`)}let R=J.setSize.bind(J);J.setSize=function(V,U,F){return v("renderer.setSize",{w:V,h:U,pr:+J.getPixelRatio().toFixed(2)}),R(V,U,F)};let H=J.setPixelRatio.bind(J);if(J.setPixelRatio=function(V){return v("setPixelRatio",{pr:+V.toFixed(2)}),H(V)},$.composer){let V=$.composer.setSize.bind($.composer);$.composer.setSize=function(U,F){return v("composer.setSize",{w:U,h:F}),V(U,F)}}v("start",{dpr:window.devicePixelRatio||1,canvas:K.width+"x"+K.height,bloom:$.bloomPass?$.bloomPass.enabled:"none"});let S=performance.now();(function V(){requestAnimationFrame(V);let U=performance.now(),F=U-S;if(S=U,N++,F>45&&F<1000)v("long frame",{ms:+F.toFixed(1),tier:$.quality.tier});if(F>L&&F<1000)L=F;if($.quality.tier!==z)v("QUALITY TIER",{from:z,to:$.quality.tier,bloom:$.bloomPass?$.bloomPass.enabled:"none"}),z=$.quality.tier;if(K.width!==W||K.height!==B)v("CANVAS RESIZED",{from:W+"x"+B,to:K.width+"x"+K.height}),W=K.width,B=K.height})(),window.addEventListener("keydown",(V)=>{if(V.key==="d"||V.key==="D"){let U=JSON.stringify({userAgent:navigator.userAgent,dpr:window.devicePixelRatio,viewport:window.innerWidth+"x"+window.innerHeight,canvas:K.width+"x"+K.height,frames:N,worstFrameMs:+L.toFixed(1),tier:$.quality.tier,events:q},null,1);if(console.log(U),navigator.clipboard)navigator.clipboard.writeText(U);v("dumped",{events:q.length,toClipboard:!!navigator.clipboard})}if(V.key==="c"||V.key==="C")q.length=0,L=0,v("cleared",{})}),window.__diag={events:q,setup:$}}let p2='<path d="M2 1 L10 6 L2 11 Z"/>',i2='<path d="M2 1 L4.5 1 L4.5 11 L2 11 Z M7.5 1 L10 1 L10 11 L7.5 11 Z"/>';function d2($,J,K){function q(){J.innerHTML=K.playing?i2:p2,$.setAttribute("aria-label",K.playing?"Pause simulation":"Play simulation")}return $.addEventListener("click",()=>{K.playing=!K.playing,q()}),q(),q}function n2($,J){let K=!1,q=document.getElementById("loader"),C=q?q.querySelector(".loader-bar"):null,D=C?C.querySelector(".loader-bar-fill"):null,Y=0;function L(z,W){if(!C||!(W>0))return;if(Y=Math.max(Y,h(z/W,0,1)),C.setAttribute("aria-valuenow",String(Math.round(Y*100))),D)D.style.transform="scaleX("+Y.toFixed(3)+")"}function N(){if(K)return;if(K=!0,L(1,1),q){if(q.classList.add("hidden"),!q.classList.contains("loader-failed"))q.setAttribute("aria-hidden","true")}}if($)$.onLoad=N,$.onProgress=(z,W,B)=>L(W,B);return window.setTimeout(N,J!=null?J:5000),N.progress=L,N}function o2($,J){J=J||{};let K=J.turnStep!=null?J.turnStep:0.35,q=J.zoomFactor!=null?J.zoomFactor:0.8,C=J.minDistance!=null?J.minDistance:1.5,D=typeof J.maxDistance==="function"?J.maxDistance:()=>J.maxDistance!=null?J.maxDistance:100,Y=document.createElement("div");Y.className="view-pad",Y.setAttribute("role","group"),Y.setAttribute("aria-label",J.label||"View controls");let L={left:'<path d="M14.5 6.5 9 12l5.5 5.5"/>',right:'<path d="M9.5 6.5 15 12l-5.5 5.5"/>',in:'<path d="M12 6.5v11M6.5 12h11"/>',out:'<path d="M6.5 12h11"/>',recenter:'<circle cx="12" cy="12" r="4.5"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3"/>'};function N(W,B,v,R){let H=document.createElement("button");return H.type="button",H.className="view-pad-btn "+W,H.setAttribute("aria-label",v),H.innerHTML='<svg class="ui-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+L[B]+"</svg>",H.addEventListener("click",R),Y.appendChild(H),H}N("view-pad-left","left","Turn left",()=>{$.azimuthTarget+=K}),N("view-pad-right","right","Turn right",()=>{$.azimuthTarget-=K}),N("view-pad-in","in","Zoom in",()=>{$.distanceTarget=h($.distanceTarget*q,C,D())}),N("view-pad-out","out","Zoom out",()=>{$.distanceTarget=h($.distanceTarget/q,C,D())});let z=null;if(J.onRecenter)z=N("view-pad-recenter","recenter","Recenter the view",J.onRecenter),z.hidden=!0;return(J.parent||document.body).appendChild(Y),{element:Y,setRecenter(W,B){if(!z)return;if(W)z.setAttribute("aria-label",W);z.hidden=!B,Y.classList.toggle("has-recenter",!!B)}}}return{bindCameraKeys:x,createFrameLoop:A0,buildNav:v0,clamp:h,createAurora:O,createLoader:n2,createOrbitControls:A,createQualityGovernor:M,createRenderer:H2,createScene:l2,createStarfield:($)=>R2(_,$,Z(537)),createSun:I,createViewPad:o2,failWebGL:j2,GLSL_NOISE:Q,glowShell:X,ignoresSceneKeys:m,initMobileHints:k0,initMobileInfoPanels:z0,initSceneAccessibility:h2,prefersReducedMotion:H0,projectToScreen:F2,revealRailButton:b0,seededRandom:Z,setText:f0,showSceneNotice:X2,wirePlayPause:d2}}();window.SPACE=w0;window.THREE=_;export{_ as THREE,w0 as SPACE};
