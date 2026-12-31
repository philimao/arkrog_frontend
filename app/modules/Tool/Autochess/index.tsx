import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Switch,
} from "@heroui/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Loading from "~/components/Loading";
import { useGameDataStore } from "~/stores/gameDataStore";
import { toast } from "react-toastify";
import OperatorPicker from "./components/OperatorPicker";
import BpPool from "./components/BpPool";
import BondTable from "./components/BondTable";
import ClassChangeQuickRef from "./components/ClassChangeQuickRef";
import KeyChess from "./components/KeyChess";
import SeasonKeyChess from "./components/SeasonKeyChess";
import EnemyPicker from "./components/EnemyPicker";
import BandTable from "./components/BandTable";
import DecisionPhaseSection from "./components/DecisionPhaseSection";
import ImageDock from "./components/ImageDock";
import { useAutochessDeck, useAutochessRecognition } from "./hooks";
import type { RecognitionEntry } from "./hooks";

type BatchModifyTarget = "pick" | "ban" | null;

export default function AutochessPage() {
  const { autochess, fetchAutochessData } = useGameDataStore();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [recognitionEntries, setRecognitionEntries] = useState<
    RecognitionEntry[]
  >([]);

  const deck = useAutochessDeck(
    autochess?.operators || [],
    autochess?.bonds || [],
  );

  const [isPC, setIsPC] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      const stored = localStorage.getItem("autochess-isPC");
      if (stored === "true") return true;
      if (stored === "false") return false;
      return window.innerWidth >= 768;
    } catch {
      return window.innerWidth >= 768;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("autochess-isPC", String(isPC));
    } catch {
      // ignore
    }
  }, [isPC]);

  const handleRecognitionResult = useCallback(
    (entry: RecognitionEntry) => {
      setRecognitionEntries((prev) => [...prev, entry]);
      const { result } = entry;
      if (result.roiResults) {
        for (const roi of result.roiResults) {
          const best = roi.best;
          if (!best || best.score < 0.4) continue;
          const op = autochess?.operators?.find(
            (o) => o.charId === best.charId || o.chessId === best.charId,
          );
          if (op) deck.addToBan(op.chessId);
        }
      }
    },
    [autochess?.operators, deck],
  );

  const recognition = useAutochessRecognition({
    onResult: handleRecognitionResult,
    isPC,
  });
  const batchInputRef = useRef<HTMLInputElement>(null);

  const handleRemoveRecognition = useCallback(
    (id: string) => {
      recognition.revokeUri(id);
      setRecognitionEntries((prev) => prev.filter((e) => e.id !== id));
    },
    [recognition],
  );

  const handleClearAllRecognition = useCallback(() => {
    recognitionEntries.forEach((e) => recognition.revokeUri(e.id));
    setRecognitionEntries([]);
  }, [recognitionEntries, recognition]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    fetchAutochessData()
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt, fetchAutochessData]);

  const matchedEnemyTypes = useMemo(() => {
    const enemyEntry = [...recognitionEntries]
      .reverse()
      .find((e) => e.result.enemyMatches && e.result.enemyMatches.length > 0);
    if (!enemyEntry?.result.enemyMatches) return [];
    const names = new Set(
      enemyEntry.result.enemyMatches.map((m) => m.templateName),
    );
    return (autochess?.enemyGroups ?? [])
      .filter((group) => [...names].some((n) => group.typeName.includes(n)))
      .map((group) => group.type);
  }, [autochess?.enemyGroups, recognitionEntries]);

  const [batchModifyTarget, setBatchModifyTarget] =
    useState<BatchModifyTarget>(null);
  const [enemyPickerResetKey, setEnemyPickerResetKey] = useState(0);
  const [samplePreview, setSamplePreview] = useState<
    "enemy" | "operator" | null
  >(null);

  const sampleImageUrl =
    samplePreview &&
    `${import.meta.env.VITE_API_BASE_URL ?? ""}/images/autochess/${samplePreview}.png`;

  const handlePick = (chessId: string) => {
    deck.addToPick(chessId);
  };

  const handleOperatorClick = (chessId: string, target: "pick" | "ban") => {
    const inPick = deck.pickOperatorIds.includes(chessId);
    const inBan = deck.banOperatorIds.includes(chessId);
    if (target === "pick") {
      if (inPick) deck.removeFromPick(chessId);
      else handlePick(chessId);
    } else {
      if (inBan) deck.removeFromBan(chessId);
      else deck.addToBan(chessId);
    }
  };

  const handleNewGame = () => {
    deck.resetDeck();
    setBatchModifyTarget(null);
    setRecognitionEntries((prev) => {
      prev.forEach((e) => recognition.revokeUri(e.id));
      return [];
    });
    setEnemyPickerResetKey((k) => k + 1);
    toast.success("已重置干员和敌人选择", { autoClose: 1000 });
  };

  if (loading) return <Loading />;
  if (failed || !autochess) {
    return (
      <section role="alert" className="bg-black-gray px-4 py-10 text-center">
        <p>暂时无法加载卫戍协议数据</p>
        <button
          type="button"
          className="mt-4 bg-ak-blue px-6 py-2 font-bold text-black"
          onClick={() => setAttempt((value) => value + 1)}
        >
          重新加载
        </button>
      </section>
    );
  }
  const versioned = autochess.season?.versioned === true;

  return (
    <>
      <div
        className={`relative min-h-screen ${recognition.isProcessing ? "pointer-events-none opacity-70" : ""}`}
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">
              卫戍协议{" "}
              <span className="text-ak-blue">
                · {autochess.season?.name ?? "盟约"}
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-light-gray">
              {autochess.operators.length} 名预设干员 · {autochess.bonds.length}{" "}
              项盟约
            </p>
          </div>
          <button
            type="button"
            onClick={handleNewGame}
            className="h-10 shrink-0 border border-mid-gray bg-black-gray px-6 text-white hover:border-ak-blue"
          >
            新游戏
          </button>
        </div>
        <section className="mb-8">
          <EnemyPicker
            key={`enemy-picker-${enemyPickerResetKey}`}
            groups={autochess.enemyGroups}
            matchedActiveTypes={matchedEnemyTypes}
          />
          <div className="flex flex-col gap-2 bg-black-gray-70 p-3 md:flex-row md:justify-between md:items-center md:gap-5">
            <div className="min-w-0 text-sm leading-relaxed text-light-gray">
              <p>
                粘贴或上传 16∶9 截图，宽度至少 720 px，
                <strong className="text-ak-red">不含模拟器边框</strong>。
              </p>
              <details className="mt-1">
                <summary className="w-fit cursor-pointer py-1 text-ak-blue">
                  截图说明与反馈
                </summary>
                <p>
                  电脑端可用{" "}
                  <a
                    className="text-ak-blue underline"
                    href="https://pixpin.cn/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    PixPin
                  </a>{" "}
                  截取游戏画面，在页面空白处粘贴。请按截图来源选择设备类型，手机截图可尝试两种类型。
                </p>
                <p>
                  识别有误时，可在影语集反馈群{" "}
                  <button
                    type="button"
                    className="text-ak-blue underline"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText("909687635");
                        toast.success("已复制群号");
                      } catch {
                        toast.info("请手动复制群号 909687635");
                      }
                    }}
                  >
                    909687635
                  </button>{" "}
                  联系管理员。
                </p>
              </details>
            </div>
            <div className="flex shrink-0 flex-col items-center gap-3">
              <div className="flex items-center gap-2 text-sm">
                <span className={isPC ? "text-light-gray" : "text-white"}>
                  模拟器
                </span>
                <Switch
                  aria-label="PC版或手机版截图"
                  isSelected={isPC}
                  onValueChange={setIsPC}
                  size="sm"
                />
                <span className={isPC ? "text-white" : "text-light-gray"}>
                  PC版 / 手机版
                </span>
              </div>
              <div className="grid w-full grid-cols-3 gap-1">
                <Button
                  className="min-w-0 rounded-none bg-black-gray text-white border border-mid-gray"
                  onPress={() => setSamplePreview("enemy")}
                >
                  敌人示例
                </Button>
                <Button
                  className="min-w-0 rounded-none bg-black-gray text-white border border-mid-gray"
                  onPress={() => setSamplePreview("operator")}
                >
                  干员示例
                </Button>
                <Button
                  className="min-w-0 rounded-none bg-ak-blue font-bold text-black"
                  onPress={() => batchInputRef.current?.click()}
                  isDisabled={recognition.isProcessing}
                >
                  批量识别
                </Button>
              </div>
              <input
                ref={batchInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = e.target.files;
                  if (files?.length) {
                    recognition.recognizeFromFiles(Array.from(files));
                  }
                  e.target.value = "";
                }}
              />
            </div>
          </div>
        </section>

        <section className="mb-8">
          <OperatorPicker
            operatorsByLevel={autochess.operatorsByLevel}
            operatorsByBond={autochess.operatorsByBond}
            bonds={autochess.bonds}
            banOperatorIds={deck.banOperatorIds}
            selectedIds={deck.selectedIds}
            batchModifyTarget={batchModifyTarget}
            onOperatorClick={handleOperatorClick}
          />
          <p className="text-sm text-light-gray mb-3">
            拖动干员至对应池，或开启下方的批量修改后点选干员。
          </p>
          <BpPool
            title="Pick 池"
            operators={deck.pickOperators}
            onDropOperator={handlePick}
            onRemoveOperator={deck.removeFromPick}
            bonds={autochess.bonds}
            limit={deck.pickLimit}
            batchModifyActive={batchModifyTarget === "pick"}
            onBatchModifyChange={(active) =>
              setBatchModifyTarget(active ? "pick" : null)
            }
          />
          <BpPool
            title="Ban 池"
            operators={deck.banOperators}
            onDropOperator={deck.addToBan}
            onRemoveOperator={deck.removeFromBan}
            bonds={autochess.bonds}
            batchModifyActive={batchModifyTarget === "ban"}
            onBatchModifyChange={(active) =>
              setBatchModifyTarget(active ? "ban" : null)
            }
            manualBondBan={{
              allOperators: autochess.operators,
              versioned,
              modes: autochess.modes,
              operatorsByBond: autochess.operatorsByBond,
              banOperatorIds: deck.banOperatorIds,
              onApplyMatching: (chessIds) => {
                chessIds.forEach((id) => deck.addToBan(id));
              },
            }}
          />
        </section>

        <BondTable bonds={deck.bondsWithState} />
        {versioned ? (
          <SeasonKeyChess
            bonds={autochess.bonds}
            operatorsByBond={autochess.operatorsByBond}
            picked={deck.pickOperators}
            banned={deck.banOperatorIds}
            onPick={handlePick}
          />
        ) : (
          <KeyChess
            operators={autochess.operators}
            banOperatorIds={deck.banOperatorIds}
            bonds={autochess.bonds}
          />
        )}
        <ClassChangeQuickRef
          bonds={autochess.bonds}
          transfers={autochess.transfers}
        />
        <DecisionPhaseSection
          modes={versioned ? autochess.modes : undefined}
          effectInfoDataDict={autochess.effectInfoDataDict ?? {}}
          enemyGains={autochess.enemyGains ?? []}
        />
        <BandTable bands={autochess.bands} />
      </div>

      <Modal
        isOpen={recognition.isModalOpen}
        onClose={() => {
          if (recognition.isProcessing) return;
          recognition.closeModal();
        }}
        isDismissable={!recognition.isProcessing}
        isKeyboardDismissDisabled={recognition.isProcessing}
        hideCloseButton={recognition.isProcessing}
      >
        <ModalContent>
          <ModalHeader>截图识别进度</ModalHeader>
          <ModalBody>
            <div className="space-y-3">
              <p className="text-sm text-default-700">
                {recognition.progress.message}
              </p>
              <p className="text-xs text-default-500">
                阶段：
                {(
                  {
                    upload: "已接收/上传",
                    queue: "排队中",
                    processing: "识别中",
                    done: "完成",
                    失败: "失败",
                    idle: "已取消",
                  } as Record<string, string>
                )[recognition.progress.step] ?? recognition.progress.step}
              </p>
              {recognition.pastedImagePreviewUrl && (
                <div>
                  <p className="text-xs text-default-500 mb-1">用户截图预览</p>
                  <img
                    src={recognition.pastedImagePreviewUrl}
                    alt="用户截图预览"
                    className="w-full max-h-56 object-contain rounded border border-default-200"
                  />
                </div>
              )}
              {recognition.isDev && recognition.lastResult && (
                <div className="rounded border border-default-200 p-2 overflow-auto max-h-48">
                  <p className="text-xs text-default-600 font-medium mb-1">
                    识别结果（dev）
                  </p>
                  <pre className="text-[11px] text-default-500 whitespace-pre-wrap break-words">
                    {JSON.stringify(recognition.lastResult, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </ModalBody>
          <ModalFooter>
            {recognition.isProcessing ? (
              <Button
                color="danger"
                variant="flat"
                onPress={recognition.cancel}
              >
                取消
              </Button>
            ) : null}
            <Button
              onPress={() => {
                if (recognition.isProcessing) return;
                recognition.closeModal();
              }}
              isDisabled={recognition.isProcessing}
            >
              关闭
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal
        size="3xl"
        isOpen={!!samplePreview}
        onClose={() => setSamplePreview(null)}
      >
        <ModalContent>
          <ModalHeader className="sr-only">
            {samplePreview === "enemy" ? "敌人示例" : "干员示例"}
          </ModalHeader>
          <ModalBody className="p-0">
            {sampleImageUrl && (
              <img
                src={sampleImageUrl}
                alt={samplePreview === "enemy" ? "敌人示例" : "干员示例"}
                className="w-full max-h-[70vh] object-contain rounded border border-default-200"
              />
            )}
          </ModalBody>
        </ModalContent>
      </Modal>

      {recognitionEntries.length > 0 && (
        <ImageDock
          items={recognitionEntries.map((e) => ({
            id: e.id,
            thumbnailUri: e.annotatedUri,
            fullUri: e.annotatedUri,
          }))}
          onRemove={handleRemoveRecognition}
          onClearAll={handleClearAllRecognition}
        />
      )}
    </>
  );
}
