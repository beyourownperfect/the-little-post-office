/**
 * Builds the scene's shaders side by side, so the page does not freeze while the graphics driver works.
 * On Windows this takes seconds when it is done one shader at a time. `linkOnly` comes from a small
 * patch to three.js in vite.config.ts; without it the first compile simply does all the work itself.
 */
export async function compileScene(renderer, scene, camera) {
  const gl = renderer.getContext();
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  // Asking for error messages waits for each shader in turn. Only worth it while developing.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  if (parallel) {
    renderer.linkOnly = true;
    renderer.compile(scene, camera);
    renderer.linkOnly = false;
    gl.flush();
    const built = () =>
      renderer.info.programs.every((p) => gl.getProgramParameter(p.program, parallel.COMPLETION_STATUS_KHR));
    for (let waited = 0; waited < 15000 && !gl.isContextLost() && !built(); waited += 50)
      await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
