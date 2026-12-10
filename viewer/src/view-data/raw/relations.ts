import type { SystemClass } from '../architecture';
import type { FeaturePathData, ViewData } from '../view-data';
import type { SystemClass as RawSystemClass } from './architecture';
import type { ImpactPath, RawImpactPath } from './impact-path';
import type { FeaturePathData as RawFeaturePathData, ViewData as RawViewData } from './view-data';

export const readRawViewData = (report: ViewData) => report as RawViewData;

export const readRawClass = (cls: SystemClass) => cls as RawSystemClass;

export const readRawPath = (path: ImpactPath) => path as RawImpactPath;

export const readRawFeaturePath = (path: FeaturePathData) => path as RawFeaturePathData;
