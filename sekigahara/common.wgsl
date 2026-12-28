struct ViewData {
 clip:mat4x4f,vp:mat4x4f,prior:mat4x4f,eye:vec4f,screen:vec4f,grid:vec4f,quality:vec4f,
}
struct Actor {
 now:FootPose,prev:FootPose,epoch:u32,band:u32,px:f32,slot:u32,
}
