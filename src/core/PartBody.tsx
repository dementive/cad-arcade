// The part as a lit mesh with its CAD edges, for games that make their own canvas.
import { regionEdgesGeometry } from '@toolpath/viewer'
import { type ReactNode, useEffect, useMemo } from 'react'
import type { Part } from './part'

/** The part as a plain lit mesh with its CAD edges, for modes with their own Canvas. */
export const PartBody = ({
  part,
  color = '#aab2bd',
  edges = '#2b3340',
  metalness = 0.35,
  roughness = 0.45,
  children,
}: {
  part: Part
  color?: string
  edges?: string | null
  metalness?: number
  roughness?: number
  /** A material to use instead of the default one. */
  children?: ReactNode
}) => {
  const lines = useMemo(() => regionEdgesGeometry(part.geometry, part.model), [part])
  useEffect(() => () => lines.dispose(), [lines])
  return (
    <group>
      <mesh geometry={part.geometry} castShadow receiveShadow dispose={null}>
        {children ?? (
          <meshStandardMaterial
            color={color}
            metalness={metalness}
            roughness={roughness}
            polygonOffset
            polygonOffsetFactor={1}
            polygonOffsetUnits={1}
          />
        )}
      </mesh>
      {edges && (
        <lineSegments geometry={lines}>
          <lineBasicMaterial color={edges} />
        </lineSegments>
      )}
    </group>
  )
}
