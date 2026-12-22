import {Effect,EffectAttribute} from 'postprocessing'
// A short focal plane keeps the player’s near glove softer than the subject.
export function lens(){
 return new Effect('RooftopFocus',`
 void mainImage(const in vec4 inputColor,const in vec2 uv,const in float depth,out vec4 outputColor){
   float z=.022*110./(110.-depth*(110.-.022));
   float r=2.6*smoothstep(2.,5.5,z)+.96*(1.-smoothstep(.36,.68,z));
   vec3 rgb=inputColor.rgb;
   if(r>.08){
    vec2 q=vec2(.94,.34);
    for(int j=0;j<10;j++){
      vec2 o=texelSize*r*sqrt((float(j)+.5)/10.)*q;
      rgb+=texture2D(inputBuffer,uv+o).rgb;
      q=mat2(-.737,.676,-.676,-.737)*q;
    }
    rgb/=11.;
   }
   outputColor=vec4(rgb,inputColor.a);
 }`,{attributes:EffectAttribute.CONVOLUTION|EffectAttribute.DEPTH})
}
