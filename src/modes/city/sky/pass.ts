import { type IUniform, ShaderMaterial, type ShaderMaterialParameters } from 'three'

/** A shader material that knows its own uniforms: `material.uniforms.uK.value` has the type it was made with. */
export class Pass<U extends Record<string, IUniform>> extends ShaderMaterial {
  declare uniforms: U
  constructor(parameters: ShaderMaterialParameters & { uniforms: U }) {
    super(parameters)
    // The same object three keeps, now with its own type.
    this.uniforms = parameters.uniforms
  }
}
