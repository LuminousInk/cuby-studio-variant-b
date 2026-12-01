"""Measure the rendered sky against an unobstructed, cloud-free control."""
import math

import bpy
import numpy as np
from PIL import Image


def mask_output(graph, depth, scratch):
    nodes, links = graph.nodes, graph.links
    sky = nodes.new('ShaderNodeMath')
    sky.operation = 'GREATER_THAN'
    sky.inputs[1].default_value = 1_000_000
    links.new(depth, sky.inputs[0])
    output = nodes.new('CompositorNodeOutputFile')
    output.directory = str(scratch)
    output.file_name = 'sky'
    output.format.media_type = 'IMAGE'
    output.format.file_format = 'PNG'
    output.format.color_mode = 'BW'
    output.save_as_render = False
    output.file_output_items.new('FLOAT', 'mask')
    links.new(sky.outputs[0], output.inputs['mask'])


def clear_sky(scene, scratch):
    """Render the same camera and color transform with only the sky world."""
    control = bpy.data.scenes.new('Clear sky control')
    control.collection.objects.link(scene.camera)
    control.camera = scene.camera
    control.world = scene.world
    control.render.engine = 'CYCLES'
    control.render.resolution_x = scene.render.resolution_x
    control.render.resolution_y = scene.render.resolution_y
    control.render.resolution_percentage = 50
    control.render.threads_mode = 'FIXED'
    control.render.threads = scene.render.threads
    control.render.image_settings.file_format = 'PNG'
    control.render.image_settings.color_mode = 'RGB'
    control.render.use_file_extension = False
    for attr in ('view_transform', 'look', 'exposure', 'use_white_balance', 'white_balance_temperature'):
        setattr(control.view_settings, attr, getattr(scene.view_settings, attr))
    control.cycles.samples = 1
    target = scratch / 'clear.png'
    control.render.filepath = str(target)
    try:
        bpy.ops.render.render(scene=control.name, write_still=True)
    finally:
        bpy.data.scenes.remove(control)
    return target


def measure_sky(frame, baseline, mask, camera):
    rgb = np.asarray(frame, dtype=np.float32) / 255
    with Image.open(baseline) as image:
        clear = np.asarray(image.convert('RGB').resize(frame.size, Image.Resampling.BILINEAR), dtype=np.float32) / 255
    with Image.open(mask) as image:
        valid = np.asarray(image.convert('L')) > 200
    rows = np.arange(rgb.shape[0])[:, None]
    # A horizontal camera's horizon is set by its principal point and sensor shift.
    horizon = rgb.shape[0] / 2 + camera.shift_y * rgb.shape[1]
    valid &= rows < math.ceil(horizon)
    if not valid.any():
        return {'sky_fraction': 0}
    rgb = rgb[valid]
    clear = clear[valid]
    luma = rgb @ np.asarray((0.2126, 0.7152, 0.0722))
    saturation = np.ptp(rgb, axis=1) / np.maximum(0.001, rgb.max(axis=1))
    row_ranks = np.broadcast_to(rows, valid.shape)[valid]
    top, low = np.quantile(row_ranks, (0.25, 0.75))
    high_luma, low_luma = luma[row_ranks <= top].mean(), luma[row_ranks >= low].mean()
    # Estimate visibly altered cloud pixels against the camera-matched control.
    # The threshold leaves room for subtle haze, bloom and quantization.
    cloud = np.linalg.norm(rgb - clear, axis=1) > 0.145
    return {name: round(float(value), 4) for name, value in {
        'sky_fraction': valid.mean(),
        'hsv_saturation': saturation.mean(),
        'blue_dominance': (rgb[:, 2] - np.maximum(rgb[:, 0], rgb[:, 1])).mean(),
        'luma_top_minus_horizon': high_luma - low_luma,
        'luma_std': luma.std(),
        'cloud_fraction_estimate': cloud.mean(),
    }.items()}
