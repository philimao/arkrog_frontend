import React from "react";
import { Svg, type SvgProps } from "../Svg";

export const WarningIcon: React.FC<SvgProps> = (props) => (
  <Svg {...props} aria-label={props.label} viewBox="0 0 20 20" fill="none">
    <path d="M10 2.5 18.5 17h-17L10 2.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M10 8v4.2M10 14.6v.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </Svg>
);
