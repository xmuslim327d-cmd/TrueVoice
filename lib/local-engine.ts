export type LocalGpuCheck = {
  available: boolean;
  passed: boolean;
  adapterName: string;
  durationMs: number;
  valuesChecked: number;
  message: string;
};

type GpuBuffer = {
  destroy(): void;
  mapAsync(mode: number): Promise<void>;
  getMappedRange(): ArrayBuffer;
  unmap(): void;
};

type GpuDevice = {
  queue: {
    writeBuffer(buffer: GpuBuffer, offset: number, data: ArrayBuffer): void;
    submit(commands: unknown[]): void;
    onSubmittedWorkDone(): Promise<void>;
  };
  createBuffer(options: { size: number; usage: number }): GpuBuffer;
  createShaderModule(options: { code: string }): unknown;
  createComputePipeline(options: { layout: string; compute: { module: unknown; entryPoint: string } }): {
    getBindGroupLayout(index: number): unknown;
  };
  createBindGroup(options: { layout: unknown; entries: { binding: number; resource: { buffer: GpuBuffer } }[] }): unknown;
  createCommandEncoder(): {
    beginComputePass(): {
      setPipeline(pipeline: unknown): void;
      setBindGroup(index: number, group: unknown): void;
      dispatchWorkgroups(count: number): void;
      end(): void;
    };
    copyBufferToBuffer(source: GpuBuffer, sourceOffset: number, target: GpuBuffer, targetOffset: number, size: number): void;
    finish(): unknown;
  };
  destroy(): void;
};

type GpuAdapter = {
  info?: { description?: string; device?: string; vendor?: string };
  requestDevice(): Promise<GpuDevice>;
};

type GpuNavigator = Navigator & {
  gpu?: { requestAdapter(): Promise<GpuAdapter | null> };
};

const STORAGE = 0x0080;
const COPY_SRC = 0x0004;
const COPY_DST = 0x0008;
const MAP_READ = 0x0001;

/**
 * Executes a tiny real compute-shader workload and verifies the GPU result.
 * This is a WebGPU runtime smoke test, not an RVC training implementation.
 */
export async function runWebGpuSmokeTest(): Promise<LocalGpuCheck> {
  const gpu = (navigator as GpuNavigator).gpu;
  if (!window.isSecureContext || !gpu) {
    return {
      available: false,
      passed: false,
      adapterName: "Not available",
      durationMs: 0,
      valuesChecked: 0,
      message: "WebGPU is not exposed in this secure browser context.",
    };
  }

  let adapter: GpuAdapter | null = null;
  let device: GpuDevice | null = null;
  const buffers: GpuBuffer[] = [];

  try {
    adapter = await gpu.requestAdapter();
    if (!adapter) throw new Error("The browser did not provide a WebGPU adapter.");
    device = await adapter.requestDevice();

    const count = 256;
    const byteLength = count * Float32Array.BYTES_PER_ELEMENT;
    const left = Float32Array.from({ length: count }, (_, i) => i * 0.5);
    const right = Float32Array.from({ length: count }, (_, i) => count - i);
    const inputA = device.createBuffer({ size: byteLength, usage: STORAGE | COPY_DST });
    const inputB = device.createBuffer({ size: byteLength, usage: STORAGE | COPY_DST });
    const output = device.createBuffer({ size: byteLength, usage: STORAGE | COPY_SRC });
    const readback = device.createBuffer({ size: byteLength, usage: COPY_DST | MAP_READ });
    buffers.push(inputA, inputB, output, readback);

    device.queue.writeBuffer(inputA, 0, left.buffer as ArrayBuffer);
    device.queue.writeBuffer(inputB, 0, right.buffer as ArrayBuffer);

    const shader = device.createShaderModule({
      code: `
        @group(0) @binding(0) var<storage, read> a: array<f32>;
        @group(0) @binding(1) var<storage, read> b: array<f32>;
        @group(0) @binding(2) var<storage, read_write> result: array<f32>;

        @compute @workgroup_size(64)
        fn main(@builtin(global_invocation_id) id: vec3<u32>) {
          let i = id.x;
          if (i < 256u) {
            result[i] = a[i] + b[i];
          }
        }
      `,
    });
    const pipeline = device.createComputePipeline({
      layout: "auto",
      compute: { module: shader, entryPoint: "main" },
    });
    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: inputA } },
        { binding: 1, resource: { buffer: inputB } },
        { binding: 2, resource: { buffer: output } },
      ],
    });

    const started = performance.now();
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.dispatchWorkgroups(4);
    pass.end();
    encoder.copyBufferToBuffer(output, 0, readback, 0, byteLength);
    device.queue.submit([encoder.finish()]);
    await device.queue.onSubmittedWorkDone();
    await readback.mapAsync(MAP_READ);

    const actual = new Float32Array(readback.getMappedRange().slice(0));
    readback.unmap();
    const passed = actual.every((value, index) => Math.abs(value - (left[index] + right[index])) < 0.0001);
    const durationMs = Math.round((performance.now() - started) * 100) / 100;
    if (!passed) throw new Error("The GPU returned an unexpected result.");

    return {
      available: true,
      passed: true,
      adapterName: adapter.info?.description || adapter.info?.device || adapter.info?.vendor || "WebGPU adapter",
      durationMs,
      valuesChecked: count,
      message: "A real WebGPU compute shader ran and its output was verified.",
    };
  } catch (error) {
    return {
      available: Boolean(adapter),
      passed: false,
      adapterName: adapter?.info?.description || adapter?.info?.device || "WebGPU adapter",
      durationMs: 0,
      valuesChecked: 0,
      message: error instanceof Error ? error.message : "The WebGPU test failed.",
    };
  } finally {
    buffers.forEach(buffer => buffer.destroy());
    device?.destroy();
  }
}
