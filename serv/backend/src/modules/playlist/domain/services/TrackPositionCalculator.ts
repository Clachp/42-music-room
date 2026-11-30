export class TrackPositionCalculator { 
    static computeAppendPosition(existingPositions: number[]): number {
        if (existingPositions.length === 0) {
            return 1000; // Initial step position
        }
        const lastPosition = Math.max(...existingPositions);
        return lastPosition + 1000; // Append after the last position
    }

    static computeMovePosition({ prevPosition, nextPosition }: { prevPosition: number | null; nextPosition: number | null }): { position: number; needsRebalance: boolean } {
        if (prevPosition === null && nextPosition === null) {
            throw new Error("Both prevPosition and nextPosition cannot be null");
        }

        if (prevPosition === null) {
            // Moving to the start of the list
            return { position: nextPosition! / 2, needsRebalance: false };
        }

        if (nextPosition === null) {
            // Moving to the end of the list
            return { position: prevPosition + 1000, needsRebalance: false };
        }

        const newPosition = (prevPosition + nextPosition) / 2;
        const needsRebalance = (nextPosition - prevPosition) < 1; // Arbitrary threshold for rebalancing

        return { position: newPosition, needsRebalance };
    }

}